# Work Studio Framework

This is a template. The user owns the design of their copy. The shipped dashboard, renderer and KITCHEN are defaults that the user can change or replace. For a new world, follow the [fresh start instructions](README.md#start-with-codex). If the current checkout points to the published framework, create the personal world separately. Never rewrite an existing Git history or push personal work upstream. Framework maintenance stays in the framework checkout.

Before personalization, ask which GitHub repo, local project group or set of related repositories should define this world. Wait for a choice unless the user already provided one or selected projects in Studio. Distinguish the world folder from the codebases it represents. Never assume every neighboring folder belongs in scope.

When someone supplies a workspace, use [workspace-world](.agents/skills/workspace-world/SKILL.md) to deliver both the everyday project dashboard and the walkable Mirage view in this checkout. Start with the existing Studio grid and the original Mirage scene. Preserve the two-step setup, project details, search, Grid and Mirage switch, lighting, materials, controls and rendering quality. Keep the dashboard useful on its own. KITCHEN is the sole built-in room. Derive additional rooms from the connected workspace. Avoid a separate app, generic generator or sample scene.

If the user already connected projects, use the authorized folders from the local registry. If they gave a path directly, use Studio’s preview and registration flow to populate the dashboard for them. Keep project-specific names and data in local state. Read each target’s own instructions and trace real workflows. Keep supplied workspaces unchanged unless the user asks for edits.

Keep local paths, runtime state, secrets and personal media out of Git. Use temporary registries for tests. See [README.md](README.md) for startup, rebuild and verification commands.

Read [the engineering philosophy](brain/philosophy.md) before changing the framework. Begin a room request with its guide under [rooms](sites/studio-brain/kitchen/rooms/README.md). Keep room-specific code there. Rebuild the directory, artwork and bundle together and run `npm run test:rooms --prefix Studio`.
