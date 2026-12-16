# Follow a Codex request

[Orders](../orders.mjs) validates the destination and owns the journal. [The runtime](steer-runtime.mjs) starts a workspace-scoped turn and confirms steering against its thread and turn IDs. [Activity](codex-activity.mjs) filters the desktop index. [Restart](restart.mjs) waits for idle before replacing the local service.

Run `npm test --prefix Studio` from the root. The test uses an isolated offline Codex fixture.

[Continuity](continuity.mjs) ranks at most twelve completed requests from the last seven days for the same target. It checks the local Codex index for the exact project root and latest completed Studio turn. A matching subject or a reference to the last two hours can start a branch. After three branches, or if the current sandbox, model or approval policy cannot be matched, the runtime starts a new thread. It never retries an uncertain turn submission. Missing metadata skips history.

Use `node Studio/requests/continuity-cli.test.mjs` to exercise the installed Codex CLI with a temporary home and a loopback model fixture. This opt-in check includes duplicate submission, service restart, branch selection and `/fresh`.
