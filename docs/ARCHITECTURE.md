# Architecture

punk-office is a small Node.js server, an optional collector process and a Three.js page. There is no framework, database or build step. It is an independent project, not affiliated with Anthropic.

## How it works

```mermaid
%%{init: {"flowchart": {"htmlLabels": false}, "themeVariables": {"fontFamily": "Arial", "fontSize": "14px"}}}%%
flowchart TD
    T[("~/.claude/projects<br/>session and subagent<br/>transcripts")] --> S["Periodic scan"]
    S --> W{"Modified inside<br/>the time window?"}
    W -- no --> O["Not reported"]
    W -- yes --> R["Read only the end<br/>of the file"]
    R -. unreadable line .-> K["Line skipped"]
    R --> A["Derive activity from<br/>unanswered tool calls<br/>and turn state"]
    A --> C{"Collector inside<br/>the server?"}
    C -- yes --> H["Hub state<br/>per machine"]
    C -- no --> Q["POST /api/collect"]
    Q -. no connection .-> Y["Retry on the<br/>next cycle"]
    Q --> H
    H -. machine silent .-> X["Machine dropped,<br/>its runs marked failed"]
    H --> E["Server-sent events<br/>to the Three.js office"]
    E --> U["Chat history, message,<br/>launch or stop"]
    U --> G{"Request valid?"}
    G -- no --> N["Refused"]
    G -- yes --> D["Command handed to the<br/>collector's long-poll"]
    D -- history --> V["Reply pushed<br/>at once"]
    V --> H
    U -- remove --> M["Stop if running,<br/>hide the agent"]
    M -. new transcript<br/>activity .-> H
    D -- launch or message --> L["warm claude CLI process:<br/>new, resumed or<br/>forked conversation"]
    L -- partial text --> H
    D -. not allowed or<br/>start error .-> F["Error returned"]
    L -- writes transcript --> T
    L -- status and answer --> H
```

## Parts

| Part | Role |
| --- | --- |
| `server.js` | The hub: serves the page, the event stream and the HTTP API. With `EMBEDDED` on, also collects from its own computer |
| `collector.js` | Reports one machine to a remote hub and carries out its commands |
| `lib/collector.js`, `lib/transcripts.js` | Build a machine's report from its transcripts and runs, and answer chat requests |
| `lib/chat.js` | Reads conversation text and remembers sessions started by the office |
| `lib/hub.js` | Keeps machines and runs, queues commands, waits for replies and merges the snapshot |
| `lib/runner.js` | Keeps one `stream-json` `claude` process per conversation, warm between turns |
| `lib/removed.js`, `lib/models.js` | Removed agents and the model allowlist |
| `lib/images.js` | Finds the images of a conversation and checks a file before it is served |
| `lib/http.js`, `lib/overrides.js` | Request checks and the store of names, roles and model choices |
| `lib/duty.js`, `lib/memory.js`, `lib/posts.js` | Tasks sent to residents, their notes and the conversation kept for each resident, machine and folder |
| `lib/auth.js` | The access key, the login page, the session cookie and the attempt limit |
| `lib/join.js`, `lib/join.sh` | Serve `/entrar`, the script that installs a collector on another machine |
| `public/` | The page: 3D scene, movement between rooms, panels, filters, chat, voice call and phone layout |
| `Dockerfile`, `compose.yaml` | The hub container |
| `deploy/` | Collector services for launchd and systemd |

`three`, `marked`, `dompurify` and `mermaid` are served from `node_modules`, so the page needs no CDN.

## From transcript to character

Each collector scans its projects folder about every 1.5 seconds and only looks at files modified within a time window (`WINDOW_HOURS`, 3 by default). It reparses a file only when its modification time changes, and reads only its last 512 KB.

The activity comes from the latest tool call that has no result yet: reading, editing, running commands, delegating, calling an external tool or waiting for you. Without one, the character is either thinking or idle, depending on whether the turn has ended. A session silent for 30 minutes is treated as idle, and finished subagents leave after 15 minutes.

Each activity maps to a room, and a session idle for 5 minutes steps out to the smoking area. The page receives a full snapshot on every update and moves characters to match it.

## Hub and collectors

The collector always initiates the connection, so machines need no open port. Every cycle it sends its machine name, agents, run states, replies and, when runs are allowed, the folders under `AGENTS_ROOT`. The response carries pending commands. A second request, `/api/collect/wait`, stays open until there is a command, and `/api/collect/push` delivers replies and partial text as they happen. The page follows a conversation through `/api/stream`.

The hub keeps everything in memory except names, roles, model choices, removed agents and the notes and conversations of residents. A machine silent for 15 seconds is removed and its running agents are marked as failed. A run not picked up within 30 seconds fails, and a chat request without a reply in 15 seconds returns an error. After a hub restart, runs still held by a collector show up again. If the same session id comes from two machines, the most recently updated one wins.

## Access key and joining

Every request passes through `lib/auth.js` before anything else. Browsers exchange the key for a session cookie on the login page; collectors send it as a bearer token on the `/api/collect` routes. Only the login page, `/healthz` and `/entrar` are public.

`/entrar` returns a shell script with the hub address filled in from the request. The script checks the key against `/auth`, downloads the collector and the service installers, whose list is derived from the imports of `collector.js`, and runs the installer for the platform. See the [README](../README.md#several-machines-over-a-private-network).

## Launched agents and chat

For a new agent the hub picks the session id before the CLI starts, so the character appears immediately and is matched with its transcript once that exists. The role goes into the system prompt and the task is written to standard input. The process is reused for the next turns and replaced when the model changes or the transcript was written by something else. It closes after `WARM_MINUTES` unused.

Removing an agent records the modification time of its transcript. It shows again only when the transcript is newer than that.

A message to an agent the office started resumes its session. A message to any other session forks it into a new session id, leaving the original untouched. The ids started by the office are kept in `~/.agent-office/sessions.json` on the machine that ran them. Subagents are read only.

The chat history is read from the transcript on demand and is not stored by the hub. Images are requested by an id the collector issued with the history, never by path. The collector checks the folder and the file signature again, and the hub checks the signature before answering the browser.

Voice recognition and synthesis happen in the browser; the hub only receives the recognised text.

See [SECURITY.md](../SECURITY.md) for what a launched agent is able to do, and the [README](../README.md#configuration) for configuration.

## Residents on duty

The people named in `residents.json` can be given tasks. The hub keeps one conversation per resident, machine and folder in `DATA_DIR/posts.json`: the first task launches a session, later ones resume it, and a new one is launched if its transcript is gone. A second task for a conversation that is still running is refused.

Each resident has a list of notes in `DATA_DIR/memory.json`, shared across machines. A session receives them when it opens, and again when they changed since its last message. The agent adds a note by closing its answer with a `<memoria>` block, which the hub stores when the run ends and hides from the chat. Notes are limited to 1,000 characters each and 8,000 per resident; the oldest notes written by the agent go first, and notes written by hand are never dropped automatically.

A working resident appears once, under their own name. After a task ends or fails they wait at the reception until that chat is opened. A running conversation whose run the hub no longer knows for 60 seconds, on a connected machine, is marked as failed; so is one whose machine has been absent for 10 minutes. A short disconnection does not end it.

The routes are `/api/duty` (`GET` for conversations and notes, `POST` to send a task), `/api/duty/reset` and `/api/duty/memory`, protected like `/api/chat`.

## Known limits

- The transcript format is undocumented and may change. Parsing is defensive about bad lines, not about a new schema.
- A permission prompt waiting on screen is not recorded in the transcript, so the character stays in the room of that tool.
- Stopping agents relies on POSIX process groups. Windows has not been tested.
