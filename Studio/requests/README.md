# Follow a Codex request

[Orders](../orders.mjs) validates the destination and owns the journal. [The runtime](steer-runtime.mjs) starts a workspace-scoped turn and confirms steering against its thread and turn IDs. [Activity](codex-activity.mjs) filters the desktop index. [Restart](restart.mjs) waits for idle before replacing the local service.

Run `npm test --prefix Studio` from the root. The test uses an isolated offline Codex fixture.
