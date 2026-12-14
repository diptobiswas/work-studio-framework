# Work Studio Framework

Connect a local workspace to a searchable project dashboard and a walkable 3D studio. Start in **KITCHEN**, the only built-in room. Each web or XcodeGen iOS project you select gets its own room in Mirage. The dashboard also supports ordinary folders.

## Start with Codex

Open the workspace you want to use in Codex and paste this prompt. No download or path edits are needed. Studio runs on macOS with Node.js 26, npm and WebGL 2.

```text
Build my own Work Studio using the workspace currently open in Codex.

Save the current workspace path first. Clone https://github.com/diptobiswas/work-studio-framework.git into a separate sibling folder. If that location is unavailable, use another writable folder outside my workspace. Never overwrite an existing checkout.

In the clone, read AGENTS.md, README.md, SECURITY.md and .agents/skills/workspace-world/SKILL.md. Follow that skill using my original workspace as the input. Check prerequisites, install the framework dependencies and start Studio locally.

Use my project structure, docs and recent work to understand what I do. Register the relevant projects through Studio’s setup flow. Personalize the searchable dashboard and build a walkable Mirage world around my real workflows. Keep KITCHEN as the design studio, preserve the existing renderer and controls, and make at least one everyday task useful in both views. Keep Codex requests and steering connected to the right projects.

Work only in the clone. Leave my workspace unchanged, skip secrets and private files, and keep everything local. Test the dashboard, enter Mirage, try the main workflow safely and return to the grid. Leave Studio running and give me the local URL, a quick tour and anything you couldn’t verify.
```

## Start manually

Use macOS, npm and Node.js 26 with `node:sqlite` and `process.execve`. Mirage needs WebGL 2. Run Studio locally on a trusted machine. Read the [security and privacy guide](SECURITY.md) before connecting a workspace.

```sh
npm ci --prefix Studio
npm start --prefix Studio
```

Open [Studio](http://127.0.0.1:4310/). Choose a local workspace, review the detected projects and select **Open dashboard**. **Explore Mirage** lets you look around first. After setup Studio opens on the searchable project grid. Choose **Mirage** to enter the 3D studio and **Grid** to return.

Setup checks your folder and its immediate subfolders for web projects, XcodeGen iOS apps and common project markers. An ordinary folder works too. It reads local metadata without running project scripts or sending a Codex request. Selections live in the Git-ignored `Studio/projects.json`. **Add projects** reopens setup.

## Customize with Codex

Open the cloned framework in Codex. Use **Customize with Codex** on the dashboard to copy a prompt for the selected folders. You can also start in Codex and provide a workspace directly.

> Use $workspace-world with /path/to/my/workspace. Set up my project dashboard and adapt Mirage to the work I do there. Preserve the existing visual quality and controls. Leave my workspace untouched.

The [workspace skill](.agents/skills/workspace-world/SKILL.md) guides Codex through both views. Personalization happens in your checkout when you submit the request. For in-world jobs, put a signed-in Codex CLI with [app-server steering support](https://developers.openai.com/codex/app-server/) on PATH. **F** opens Rooms. **C** opens a request in a connected room. Submitting one allows Codex to edit its mapped project. The activity adapter reads local Codex thread metadata.

Choose **Effort** for a new request. Double-tap **Command** to attach the current Mirage view. Click the thumbnail to remove it. Press **Enter** once for a new line or twice quickly to send. From outside, a capture opens a KITCHEN draft. Check the destination before sending.

Open the history icon in the composer for the project changelog. Each room also shows its latest requests on the wall when history is available.

### Steer an active request

Select a running Studio job in the activity panel or press **F** and select it in Rooms. Type a follow-up and choose **Steer**. The composer confirms delivery to that turn. If a connection drops, retry the same message without editing it. Closed turns and unrelated desktop threads cannot receive steering messages here.

### Restart after a local update

Use **Rooms → Restart Studio** to reload the local Node service. A queued restart waits for Studio jobs and dictation to finish. Independent desktop conversations can keep running.

## Source map

Read [Put the work where the request starts](brain/philosophy.md) and the [room guide](sites/studio-brain/kitchen/rooms/README.md) before changing Mirage.

- [Studio](Studio/app.jsx) contains the Grid and Mirage views, project registration and build library.
- [Mirage](sites/studio-brain/kitchen/src/) contains the original scene, interiors, controls, Press WebGL 2 renderer, shaders and lighting baker. [Runtime files](sites/studio-brain/public/kitchen/) include the shipped bundle, materials, light maps and room signs.
- [World engine](Studio/worlds/) contains the standalone compiler, editor, material system, light transport, offline export and source templates.
- [Codex requests](Studio/orders.mjs), [activity](Studio/requests/codex-activity.mjs) and the [composer](sites/studio-brain/factory/src/orders.js) handle local jobs, progress and thread history. The local bridge retains the historical Windpost route name.

The library starts empty. Use **WASD** to walk, drag to look around, or press **F** to jump straight to a room. **Step outside** returns you to the salt flat. To add other kinds of project rooms, use the skill to connect their workspace actions. The compiler examples are independent of the Mirage library.

## Verification and engine tools

Run `npm run test:rooms --prefix Studio` for the fast structure, bundle and sightline checks. Run `npm test --prefix Studio` with Chrome installed. The tests check local privacy boundaries and project routing. The headless browser test uses a temporary workspace and registry, runs an offline Codex app-server fixture, and exercises setup, search, room discovery, screenshots, concurrent requests, follow-up delivery and a queued service restart.

Rebuild Mirage after source changes with `sh sites/studio-brain/kitchen/build.sh`. The standalone editor uses `npm ci --prefix Studio/worlds` and `node Studio/worlds/world.mjs --help`. Its baker uses Apple Clang and sips. The Mirage lighting baker also needs ImageMagick.

## License

[MIT](LICENSE) © 2026 Dipto Biswas. See [third-party notices](THIRD_PARTY_NOTICES.md) for Three.js, Poly Haven materials and dependency licenses.
