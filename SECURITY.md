# Security Policy

punk-office is an independent project, not affiliated with, endorsed by or sponsored by Anthropic. Problems in Claude Code itself should be reported to Anthropic.

## Supported versions

Only the latest release receives fixes.

## Reporting a vulnerability

Email samuelrmsdev@gmail.com with a subject starting with `[punk-office security]`. Do not open a public issue. Include the version, the operating system, the steps to reproduce and the impact you expect. Remove private transcript content.

This is a volunteer project, so there is no guaranteed response time. Please allow time for a fix before publishing details.

## Read this first

**punk-office is protected by one shared access key, on by default.** Whoever has the key can use everything: see your agents, **read the text of their conversations** and, on every machine with `ALLOW_RUN=1`, run commands as your user. With `OFFICE_AUTH=off`, whoever can reach the server has the same power without any key.

**Launching or messaging an agent from the office runs code on that machine.** The `claude` CLI is started in non-interactive mode, as the user running the server or collector, with `--permission-mode auto` and `--permission-prompts none`. That agent can edit and delete files and run commands. In a voice call, what the browser recognises is sent right away, with no confirmation step.

- This is not a sandbox. `auto` mode blocks some actions and anything that would ask for confirmation is denied because nobody can answer, but neither is an isolation boundary.
- The folder where the agent starts is **not a limit**. Commands can reach the rest of the disk and the network.
- A new agent starts in a folder inside `AGENTS_ROOT` (default `~/dev`), and a message is only accepted for a session whose folder is `AGENTS_ROOT` or inside it, both checked after resolving symlinks. This restricts the starting point only.
- A copy made to answer a message inherits the context of the original conversation and works in the same folder.
- Non-interactive mode shows no folder trust prompt. Settings, hooks and MCP servers defined by the project and by your user apply. Only pick folders you trust.
- The agent inherits the environment of the server or collector, apart from the variables that tie a process to an existing session. Secrets exported there are visible to it.
- Every agent uses your quota or incurs charges like any other session. Up to 4 run at once per machine, with no time limit.
- Launching and messaging are **on** by default with `npm start` (`ALLOW_RUN=0` turns them off) and **off** by default for `collector.js` (`ALLOW_RUN=1` turns them on). `ALLOW_RUN=0` does not hide conversations.

## Residents on duty

A task sent to a resident is a launched agent: everything above applies, and whoever can launch agents can also read, add, edit and delete the residents' notes.

The notes are sent to later sessions of that resident on **any machine**. An agent writes them, so content it read in one repository can steer a note that follows the resident elsewhere (stored prompt injection). Notes are presented as notes and not as instructions, which is not a guarantee. Review and delete them in the resident's panel. Agents are told not to record secrets, keys or passwords, but nothing enforces it.

## Threat model

### What the server defends against

The target is a web page from another origin, open in your browser, trying to read your sessions or launch agents.

- The page, the event stream, every `/api` route and the collector routes require the access key. Browsers exchange it for an `HttpOnly`, `SameSite=Strict` cookie (`Secure` over HTTPS); collectors send it in a header. Comparisons are timing-safe. After 20 wrong attempts from one address, that address is refused for up to 5 minutes. The key is generated with 192 bits of randomness and stored in `DATA_DIR/office.key` with mode `0600`.
- Only the login page, `/healthz` and the `/entrar` installer are public. The installer and the files it serves are the published source and contain no key.
- The server listens on `127.0.0.1` unless `HOST` says otherwise. The provided Compose file publishes the port only on the private address you set (`BIND_IP`) and on the host loopback.
- Requests whose `Host` is not `localhost`, `127.0.0.1` or listed in `HOST` or `ALLOWED_HOSTS` are refused, which counters DNS rebinding.
- Browser routes that change something require `POST`, an `application/json` body, an `Origin` matching the office and a random token created at each start.
- Reading a conversation or the output of a launched agent requires the token.
- The collector route refuses any request carrying an `Origin` and requires a custom header, so web pages cannot use it. Authentication is the access key.
- Request bodies are limited: 64 KB from the browser, 8 MB from a collector.
- No CORS headers are sent, and responses carry `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `nosniff` and a same-origin resource policy.
- The CLI is started without a shell. A collector opens no port and refuses HTTP redirects.

### What it does not defend against

- **Anyone holding the key.** There are no user accounts, roles or per-device revocation. Changing the key is the only way to cut access: delete `office.key` (or change `OFFICE_KEY`), restart the hub and give the new key to browsers and collectors.
- **Running with `OFFICE_AUTH=off`.** Any program or device that can connect can obtain the token, read conversations, rename agents, launch or message them where allowed and register fake collectors.
- **Plain HTTP.** The key and the cookie are sent unencrypted. Use a VPN that encrypts the traffic, or HTTPS through a reverse proxy.
- **Weak keys of your own.** The attempt limit slows guessing but is kept in memory and counted per address. Connections from loopback, `10.x`, `172.16-31.x` and `192.168.x` addresses are treated as a local proxy, so a client there can vary `X-Forwarded-For` to get around the limit. This includes clients of a VPN or LAN that uses those ranges.
- **Impersonated collectors with the key.** `/api/collect` accepts any machine name from a key holder.
- **A hostile hub.** A collector answers history requests from the hub at `HUB` and, with `ALLOW_RUN=1`, runs what it sends. It also receives the key. Protect that host and check the address.
- **Other networks.** Encryption and device identity between machines come from your VPN. punk-office adds neither, and a plain LAN provides neither.
- **Exposure by you.** A public tunnel (such as Tailscale Funnel), a public proxy, a router port forward or publishing on `0.0.0.0` hands the same power to strangers. Do not do it. A reverse proxy used for HTTPS must listen only on the private address.
- **Other local users in single-machine mode.** A loopback port is reachable by every local account, which then only has the key between it and your sessions. Do not run punk-office on a multi-user host.
- **Malicious browser extensions** or anything else able to act inside the office page.
- **Prompt injection.** A launched agent reads files and web content that may carry instructions meant to mislead it.

Narrow who can reach the hub with the access rules of your VPN or firewall, and keep `ALLOW_RUN=0` wherever you do not need it.

## Data

- Transcripts under `~/.claude/projects` are read on the machine that owns them and may contain sensitive content.
- Collectors send metadata to the hub: session titles, roles, project folder names, models, activity, a file name or short description of recent actions, and the machine name. With `ALLOW_RUN=1` they also send the names of the folders directly under `AGENTS_ROOT`, and the final answer or error of agents run from the office.
- When someone opens a chat, the machine sends up to the last 50 messages of text of that conversation through the hub to the browser. Tool calls and results are left out, but the text itself may quote files or secrets. The hub does not save it.
- **Voice calls** use the browser's speech recognition. In Chrome, microphone audio is sent to Google for transcription; other browsers may use their vendor's cloud. Spoken replies use the browser's speech synthesis, which in some voices is also a remote service.
- The values shown in the office can be sensitive, so check screenshots and recordings before sharing them.
- Residents' notes and conversations are stored in `memory.json` and `posts.json` in `DATA_DIR`, with mode `0600`.
- Names and roles you assign are stored in `overrides.json` in `DATA_DIR` (the project folder by default, which git ignores).
- The ids of sessions started by the office are stored in `~/.agent-office/sessions.json` on the machine that ran them.
- Answers and stop controls of launched agents live in memory. A normal shutdown of the server or collector signals its agents to stop; if it is killed by force, they keep running.
- The collector installers write their settings to `~/Library/LaunchAgents` (macOS) or `~/.config/punk-office` (Linux). When the hub uses an access key, these files contain it, with mode `0600`. The `/entrar` command also keeps it in `~/punk-office/.join`, with the same mode.

## Transcript format

The transcript format read by this project is undocumented and may change in any Claude Code release. A change can make characters show wrong states or disappear. Do not rely on the office as an audit log or to confirm that an agent has stopped.
