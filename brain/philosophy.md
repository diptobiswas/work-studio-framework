# Put the work where the request starts

A room should explain how to change itself. When a person stands in KITCHEN and asks to move the history panel, start with the [room guide](../sites/studio-brain/kitchen/rooms/kitchen/README.md). Its definition owns the panel position. No camera adjustment or renderer change is needed.

| Request | Start here |
| --- | --- |
| Change a room’s appearance or add a new destination | [Room guides and registrations](../sites/studio-brain/kitchen/rooms/README.md) |
| Change movement, glass or the way every projection is rendered | [Shared engine and interaction code](../sites/studio-brain/kitchen/src/) |
| Connect a project to the dashboard | [Project readers](../Studio/apps/README.md) and [workspace setup](../Studio/workspace.mjs) |
| Change what pressing C edits | [Request routing](../Studio/orders.mjs) and [room directory](../Studio/mirage-rooms.mjs) |
| Follow a running turn or diagnose a queued restart | [Codex runtime](../Studio/requests/README.md) |
| Read private data for a room | [Local data boundary](../Studio/rooms/README.md) |

## One owner for each decision

Keep a room’s guide, definition, geometry, source art, shaders and focused tests together. Start with the smallest folder that owns the result. Move behavior into shared code when another room needs it. Register scenes and displays separately so the lighting baker can use the geometry without a browser.

Use stable IDs for requests, drafts, receipts and history. Render from properties. For example, an empty exhibit should remove the globe, obstacle, projector, beam and exhibit light together. A neighboring project should still have all five.

## Keep appearance and authority separate

Press C in a project to work on its registered source. Press C in KITCHEN to change Mirage, including the appearance of a project room. A world definition can describe a design destination. It cannot supply a filesystem path or grant access to project data.

Keep personal workspaces out of the distributable framework. Run the [checks](../README.md#verification-and-engine-tools) with synthetic data. Test a change from the door and inside, then visit an unchanged neighbor. Verify the target of a request as well as the pixels.

Project type determines placement. [iOS bays](../sites/studio-brain/kitchen/rooms/ios.js) and web rooms count separately so adding a native project preserves the web landing. [Request history](../Studio/requests/continuity.mjs) follows a validated target and root, independently of its position in the world.
