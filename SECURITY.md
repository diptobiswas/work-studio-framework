# Security and privacy

Studio is a single-user development tool. Run it on a trusted Mac and open the loopback URL printed at startup. Keep the local server off shared networks, tunnels and public hosts. Other processes running as your user may be able to read local data. Use a separate OS account on a shared machine.

## What Studio reads and writes

- **Setup** reads project manifests, directory names and icon files. The dashboard also reads local Xcode build metadata. Setup runs no workspace scripts. Choose just the folders you want to use.
- **GitHub imports** contact GitHub over HTTPS only when you choose Clone & review. Every listed public repo is downloaded before you select projects. Copies stay in `~/Work Studio Sources/<owner>/<repo>` even if you go back. Studio skips submodules and hooks and sets a disabled push URL on new copies. Use trusted repos and check the local target before submitting a Codex job.
- **Saved state** includes absolute project paths and build records in `Studio/projects.json` and job metadata in `.studio/threads.jsonl`. Git ignores these files. Keep custom `STUDIO_DATA` paths outside the checkout. Check staged changes before sharing any personalized world.
- **Activity** reads a local Codex index. The panel shows jobs tracked by Studio and activity from the framework and registered web and iOS project directories. Project names, titles and status can appear on screen.
- **Codex** can check sign-in while Mirage is open. A job starts when you submit a request. Commands from KITCHEN target Mirage. Commands from a project room target the selected web or iOS project. Studio starts an isolated [app-server session](https://developers.openai.com/codex/app-server/) with workspace-write and passes the request through standard input. Codex may send context to its configured service, use enabled tools and change files. Review the target, project instructions, permissions and local changes first.
- **Screenshots** capture only the Mirage canvas and can include project names or thread details. Check the preview before sending. Studio accepts a bounded inline JPEG, passes it to Codex with the message and excludes it from the Studio journal. When you choose to refresh Mirage for an update, pending drafts and images briefly use tab session storage so the page can restore them.
- **Restarts** require the current service session and the same local request checks as job submissions. The server chooses a fixed Node executable and entry point.
- **Follow-ups** can send earlier conversation context, including prior inputs, to the configured Codex service when branching from a verified completed turn on the same target. Studio records turn identifiers, branch depth, reset boundaries and filtered handoff notes of up to 240 characters in its local journal. Filtering cannot guarantee redaction. Keep sensitive information out of requests. Prefix a new request with `/fresh` to exclude earlier Studio context. Old receipts and Codex history remain on disk.
- **Steering** targets an active turn launched by this Studio process. The bridge checks the job key, thread and turn, then waits for acknowledgement. Retry identifiers and message digests stay in memory until the turn ends. Codex may retain messages in its own history.
- **Dictation** is optional. The browser asks for microphone access. The local bridge passes audio to the macOS speech helper. Studio does not save the recording.
- **World builds** execute JavaScript from the world definition on your machine. Review templates, build scripts and runtime code before compiling third-party worlds.

## Reporting a problem

Use GitHub’s [private reporting form](https://docs.github.com/en/code-security/security-advisories/guidance-on-reporting-and-writing-information-about-vulnerabilities/privately-reporting-a-security-vulnerability) when available. If unavailable, open an issue asking the maintainer for a private contact channel. Keep technical details, credentials, logs and workspace contents out of public issues.

Include the revision, operating system, Node version and a small synthetic example in the private report. Do not send personal workspaces or Codex history.
