# KITCHEN

Start in [index.js](index.js) for the pavilion, hearth, tree, lights and signs. Edit [seating.js](seating.js) for the sofas and chair. Move the beam or either projection in [room.js](room.js). Change the entrance lettering in [display.js](display.js) and edit the [source mark](assets/mark-base.webp) before rebuilding.

The [lighting probes](lounge.glsl) pair with [the offline baker](lounge.h). After geometry changes run `sh sites/studio-brain/kitchen/bake/bake.sh lounge` from the root. Follow the [room build guide](../README.md). Run [sightline tests](sightlines.test.mjs) and walk around the hearth. The mark should face the viewer. Check the history wall with a populated journal.

### Living shoreline and pavilion garden · 2026-12-14

[Maple](maple.js) builds the roots, scaffold branches and pairs of folded leaves in one seeded mesh. [ProcThreeTree](https://github.com/SamG-Coder/ProcThreeTree) informed the branching, leaf shape and separation of branch sway from tip flutter. The garden keeps its existing collision bounds. Bake the standing tree with the rest of the room. Loose leaves exist only in the browser.

[Shore](../../src/shore/index.js) owns the waders, passing flock, sedges and wakes. Their poses use Mirage’s existing animation clock. The mirror and the direct view each cull the standing birds and beds against their own camera. The glass, entrance signs and project displays draw after the lake. [Shore tests](shore.test.mjs) check clearance and the fixed-size trail.

The [Blueprint Bin collection](https://github.com/portons/blueprintbin) informed three choices in this renderer.

- [Moving cloud shadows](https://github.com/portons/blueprintbin/blob/main/content/techniques/volumetric-clouds/implementations/samg-coder-solstice--moving-cloud-shadows.json) share the spare texture channel in [Press](../../src/engine/press.js). The [sky and light](../../src/light.glsl) use the same wind.
- [Water surface effects](https://github.com/portons/blueprintbin/blob/main/content/techniques/water-surface-effects/implementations/wave-harmonic-crest.json) use two scales of travelling ripples and the existing planar reflection in the [lake shader](../../src/lake.glsl).
- [Grass motion](https://github.com/portons/blueprintbin/blob/main/content/techniques/grass-rendering/implementations/brunosimon-folio-2025.json) keeps the root fixed while [the tip bends](../../src/shore/motion.glsl) in a gust or when a visitor passes.

Run the [frame comparison](../../../../../Studio/mirage-frames.mjs) with `npm run test:frames --prefix Studio` from the framework root. To compare a previous framework revision, append ` -- --against=<commit>`. Use revisions with matching assets apart from the bundle and pavilion bake. Run separately from other graphics tests. Portrait uses browser emulation.

The copper hearth and its five engraved rings share the same center as the idle hologram and live beam. Move them together with `hearthZ` in [room.js](room.js). Keep project labels on their own entrances.
