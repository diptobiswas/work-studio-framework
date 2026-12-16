# Work Studio Framework

**[Use this template](https://github.com/diptobiswas/work-studio-framework/generate) to start your own world.** Give it a name, choose your account and visibility, and clone **your new repo**. GitHub starts it with [one initial commit](https://docs.github.com/en/repositories/creating-and-managing-repositories/creating-a-repository-from-a-template). A normal clone of this framework includes the framework’s public commit history.

Your **world repo** holds your dashboard, rooms and tools. Your **project repos** are the code you work on. For example, a mobile app, its API and a shared library can all belong to one world while keeping their own Git histories.

KITCHEN is the starting room. Change the layout, replace the art, add rooms or rethink the whole dashboard. Keep the [MIT license](LICENSE) with copies you share. You never need to send changes back here.

## Start with Codex

Open Codex where you work and paste the prompt below. It also works inside a new repo you created with **Use this template**. Studio runs on macOS with Node.js 26, npm and WebGL 2.

```text
Build my own Work Studio. First ask me which codebase to focus on. Offer one GitHub repo, a local project or project group folder, or a list of related repos. Suggest the current project if relevant. Wait for my choice unless I already specified it.

If I’m already in my own copy of Work Studio, use it. Otherwise download https://github.com/diptobiswas/work-studio-framework/archive/refs/heads/main.zip and extract it into a new, unused sibling folder outside my projects. Start a fresh local Git repo on main with one initial template commit and no remote. If Git identity is unavailable, use the extracted files without initializing Git. Never overwrite a checkout, remove Git history, fork the framework or publish anything.

In my world folder, read AGENTS.md, README.md, SECURITY.md and .agents/skills/workspace-world/SKILL.md. Check prerequisites, install dependencies and start Studio locally. Use $workspace-world to register only my chosen repos through setup. Prefer existing checkouts. For private repos ask for local paths, never tokens.

Understand how the selected projects fit together from their docs, structure and recent work. Personalize the searchable dashboard and walkable Mirage world around one task I actually do. Start with KITCHEN and the existing renderer and controls. Make the design my own. Check that Codex requests and steering target the right projects.

Edit only my world. Treat project code as read-only context, skip secrets and unrelated files, and keep personal data out of Git. Test the task safely, enter Mirage and return to the grid. Leave Studio running and give me its URL, the world folder, a short tour and any unverified steps.
```

## Start manually

Use your new template repo or [download the ZIP](https://github.com/diptobiswas/work-studio-framework/archive/refs/heads/main.zip) and extract it outside your codebase for a local world without Git history. **Already cloned the framework?** Keep that checkout intact. Start a separate copy using either option and bring over any personal edits you want to keep. A fresh copy won’t include uncommitted work or local project selections.

From your world folder, use macOS, npm and Node.js 26 with `node:sqlite` and `process.execve`. Mirage needs WebGL 2. Read the [security and privacy guide](SECURITY.md) before connecting a workspace.

```sh
npm ci --prefix Studio
npm start --prefix Studio
```

Open [Studio](http://127.0.0.1:4310/) and choose what your world should focus on.

- **Local folder** accepts a single checkout, a project group folder or an ordinary folder. Studio checks that folder and its immediate children. Use this for private repos or active branches.
- **GitHub** accepts up to ten public GitHub URLs or `owner/repo` names, one per line. **Clone & review** downloads shallow copies into `~/Work Studio Sources` before selection. Existing copies are reused without pulling. Use a local folder if you want to work with your own changes.

Review the list, select the projects that belong together and choose **Open dashboard**. **Add projects** lets you include more folders or repos later. Setup saves paths in the Git-ignored `Studio/projects.json` without running project scripts or starting Codex.

Choose **Mirage** to enter the world and **Grid** to return. Web and XcodeGen iOS projects get rooms automatically. Other repositories appear on the dashboard and can get custom rooms through Codex.

## Customize with Codex

Open your world folder in Codex. Use **Customize with Codex** on the dashboard to copy a prompt for the selected folders. You can also start in Codex and provide a workspace directly.

> Use $workspace-world with /path/to/my/workspace. Set up my project dashboard and adapt Mirage to the work I do there. Preserve the existing visual quality and controls. Leave my workspace untouched.

The [workspace skill](.agents/skills/workspace-world/SKILL.md) guides Codex through both views. Personalization happens in your checkout when you submit the request. For in-world jobs, put a signed-in Codex CLI with [app-server steering support](https://developers.openai.com/codex/app-server/) on PATH. **F** opens Rooms. **C** opens a request in a connected room. Submitting one allows Codex to edit its mapped project. The activity adapter reads local Codex thread metadata.

Choose **Effort** for a new request. Double-tap **Command** to attach the current Mirage view. Click the thumbnail to remove it. Press **Enter** once for a new line or twice quickly to send. From outside, a capture opens a KITCHEN draft. Check the destination before sending.

Open the history icon in the composer for the project changelog. Each room also shows its latest requests on the wall when history is available.

### Follow up on finished work

Press **C** in the same room and describe the next change. A request like “Make that heading smaller” can branch from a recent finished turn. Each request gets its own thread. Studio can also include up to three short notes from verified work on that target.

Start a new request with `/fresh` to skip earlier context for that target. For example, `/fresh Check the layout on mobile` starts a new history without erasing old receipts. Use **Steer** for work still running.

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
