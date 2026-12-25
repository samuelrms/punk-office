# punk-office

[Português (Brasil)](README.pt-BR.md)

**Your Claude Code sessions, alive in a dark punk 3D office.**

Terminals pile up, subagents spawn other subagents, and one of them has been waiting for your answer for ten minutes. punk-office turns all of that into a place you can look at: every session is a character, every kind of work is a room, and the ones waiting for you stand out. Click one to read what it has been saying, send it an instruction, or call it and talk.

Run it on one computer, or gather every machine you work on into a single office over a VPN or private network.

punk-office is an independent project, not affiliated with, endorsed by or sponsored by Anthropic.

![The office seen from above at night, with characters from several machines spread across the rooms](docs/screenshots/office.png)

All names, machines and projects in the screenshots are made up. The interface is in Brazilian Portuguese; this guide quotes the buttons as you will see them.

## Contents

- [What you get](#what-you-get)
- [Online demo](#online-demo)
- [Quick start on one machine](#quick-start-on-one-machine)
- [Several machines over a private network](#several-machines-over-a-private-network)
- [HTTPS, voice calls and phones](#https-voice-calls-and-phones)
- [Using the office](#using-the-office)
- [On a phone](#on-a-phone)
- [Controls](#controls)
- [Configuration](#configuration)
- [Security model](#security-model)
- [How it works](#how-it-works)
- [Troubleshooting](#troubleshooting)
- [Limitations](#limitations)
- [Contributing and license](#contributing-and-license)

## What you get

- **Living rooms.** Every room has its own light, props and sound, characters move according to what they are doing, and it sometimes rains in the yard. Sound starts muted.
- **Ten chaotic pets.** Two cockatiels, three cats, three dogs, a baby goat and a mini cow roam, play, fight and pester the characters. Click one to meet it, or switch them off with the Pets button.
- **A 3D punk office in the browser.** Lit rooms inside a night scene, built with Three.js. No CDN, no build step.
- **Rooms by activity.** Characters walk to the room that matches what the agent is doing right now.
- **Smoking area.** After 5 quiet minutes a character leaves the break room and goes outside for a smoke.
- **Chat with your agents.** Read the conversation, with Markdown, diagrams and images, and send instructions.
- **Voice call.** Talk to an agent and hear it answer, using your browser's speech features.
- **Filters.** By machine, by situation, or by name, role or project.
- **Names and roles** for any character. They survive restarts.
- **Launch agents from the office.** Pick a machine, a project folder, a name, a role, a model and a task.
- **Multi-machine.** An always-on hub gathers the agents of all your machines, each labelled and coloured by where it runs.
- **Access key** on by default.

| Room (as shown) | When a character goes there |
| --- | --- |
| Biblioteca (library) | Reading and searching files or the web |
| Código (code) | Editing or writing files |
| Terminal | Running commands |
| Mesas (desks) | Thinking, or using any other tool |
| Reunião (meeting room) | Delegating to other agents |
| Integrações (integrations) | Calling an MCP tool |
| Recepção (reception) | Waiting for your answer or plan approval |
| Copa (break room) | Turn finished |
| Fumódromo (smoking area) | Quiet for more than 5 minutes |

![The smoking area outside the office](docs/screenshots/smoking-area.png)

## Online demo

[punkoffice.samuelramos.dev](https://punkoffice.samuelramos.dev) runs the same interface with invented machines and agents, entirely in your browser. There is no backend: launching, renaming, removing, filtering and chat answers only exist in that tab. A voice call asks for the microphone only after you start it.

"Entrar na sala ao vivo" asks for the address of your own hub, keeps it only in your browser's local storage and takes you there. "Esquecer endereço" erases it.

`npm run build:demo` writes the site to `dist-demo/`; the `Demo` workflow publishes it to GitHub Pages on every push to `main`. In a fork, choose "GitHub Actions" as the Pages source and change the domain in `scripts/build-demo.mjs`.

## Quick start on one machine

You need **Node.js 20 or newer**, on Linux or macOS. The `claude` CLI is only needed to launch and message agents from the office.

1. Get the code and start it.

   ```bash
   git clone https://github.com/samuelrms/punk-office.git
   cd punk-office
   npm ci
   npm start
   ```

2. The first start prints an access key in the terminal, once. To read it again:

   ```bash
   cat office.key
   ```

3. Open http://localhost:4545 and type the key. The browser remembers it.

   ![Login screen asking for the access key](docs/screenshots/login.png)

4. Start a Claude Code session in any terminal. A character shows up within a few seconds. Sessions quiet for more than 3 hours are not shown (`WINDOW_HOURS`).

The server listens on `127.0.0.1` only and shows the sessions of this computer. Voice calls work on this address.

In this mode, launching and messaging agents is **enabled**, for folders inside `~/dev` (`AGENTS_ROOT`). For a read-only office:

```bash
ALLOW_RUN=0 npm start
```

To update: `git pull`, `npm ci`, then restart.

## Several machines over a private network

```
  laptop ──┐
  desktop ─┼──  private network  ──  hub (always-on box, Docker)  ──  browser, phone
  server ──┘
```

- **Hub**: serves the page and merges what the machines send. It runs in Docker on a Linux box that stays on. It reads no transcripts of its own.
- **Collector**: a small Node.js process on each machine, **outside Docker**, so it can see `~/.claude` and the `claude` CLI. The hub box needs one too if you also run Claude Code on it.

The collector opens the connection to the hub, so your machines need no open port.

Any VPN or private network works: WireGuard, Tailscale, Headscale, ZeroTier, NetBird, OpenVPN or a plain LAN. punk-office does not detect or call any of them. What matters is that every machine and browser can reach the hub's private address, and that nobody else can.

The examples use a hub called `MY-HUB`.

![A room seen up close, with coloured machine labels on each character](docs/screenshots/machines.png)

### Step 1. Put every device on the network

Install your VPN on the hub, on each machine and on the phone, and join them all to the same network. Then find the hub's address on that network. It is the value of `BIND_IP` in the next step.

| Network | Where to find the hub's address, on the hub |
| --- | --- |
| WireGuard | The `Address` of its interface, for example `ip -4 addr show wg0` |
| Tailscale or Headscale | `tailscale ip -4` |
| ZeroTier | `sudo zerotier-cli listnetworks` |
| NetBird | `netbird status` |
| OpenVPN | The address of the tunnel interface, for example `ip -4 addr show tun0` |
| Plain LAN | `ip -4 addr`. Reserve the address in your router so it does not change |

Interface names depend on your setup. Before going on, check that each machine can reach that address, for example with `ping`, if your network allows it.

Whoever is outside the network cannot open the office. To let someone in, add their device to the network, and remember they will have [full access](#security-model). On a plain LAN, every device on it can reach the hub, the traffic is not encrypted and the access key is the only protection, so use it only on a network you trust.

### Step 2. Start the hub

On the always-on box, with Docker and Docker Compose:

```bash
git clone https://github.com/samuelrms/punk-office.git
cd punk-office
cp .env.example .env
```

Edit `.env`:

| Variable | Value |
| --- | --- |
| `BIND_IP` | The hub's address on the private network, from step 1 |
| `ALLOWED_HOSTS` | **Every** name you will type to reach the office, comma separated, for example `my-hub:4545,x.x.x.x:4545,office.example.com` |
| `PORT` | `4545` by default |
| `OFFICE_KEY` | Empty to have one generated, or your own (8 to 256 characters, no spaces) |

```bash
docker compose up -d --build
docker compose ps
docker compose exec hub cat /data/office.key
```

Open `http://my-hub:4545` and type the key. If your network does not resolve the hub's name, use its address instead, here and in the commands below. The office is empty until a machine joins.

The port is published on `BIND_IP` and on the hub's own `127.0.0.1`, never on other interfaces. Do not set `BIND_IP` to `0.0.0.0`. The container runs as a non-root user with a read-only root filesystem, restarts unless you stop it, has a healthcheck, and keeps the key, names and roles in a named volume.

### Step 3. Join each machine

On every machine that runs Claude Code (Linux or macOS, Node.js 20 or newer), as your own user, not root:

```bash
curl -fsSL http://my-hub:4545/entrar | bash
```

Use the same address you open the office with. The command asks for the access key, downloads the collector from the hub into `~/punk-office`, installs it as a service (systemd user unit on Linux, launchd agent on macOS) and starts it. The machine shows up in the office within seconds.

Nothing else needs to be set:

| Value | Default when joining |
| --- | --- |
| `MACHINE` | The machine's short host name, in capitals |
| `ALLOW_RUN` | `0`, read only |
| `AGENTS_ROOT` | `~/dev` if it exists, otherwise `~/Documentos` or `~/Documents` |
| `WINDOW_HOURS` | `3` |
| `CLAUDE_BIN` | Found automatically |

Variables go **before `bash`**, not before `curl`:

```bash
curl -fsSL http://my-hub:4545/entrar | MACHINE=NITRO ALLOW_RUN=1 bash
curl -fsSL http://my-hub:4545/entrar | OFFICE_KEY=your-key bash
curl -fsSL http://my-hub:4545/entrar | AGENTS_ROOT="$HOME/code" bash
```

- `ALLOW_RUN=1` lets the office launch and message agents on that machine. **Read the [security model](#security-model) first.**
- `MACHINE` must be different on every machine. Two with the same name overwrite each other.
- `OFFICE_KEY` skips the prompt. The value stays in your shell history.

On Linux, run this once so the collector keeps running after you log out, which matters on a machine you reach over SSH:

```bash
sudo loginctl enable-linger "$USER"
```

If the hub box itself runs Claude Code, join it too, using `http://localhost:4545/entrar`.

**Update** a machine by running the same command again. It keeps the values of the previous run unless you pass new ones. **Remove** it:

```bash
curl -fsSL http://my-hub:4545/entrar | bash -s -- --remover
```

The command runs whatever the hub sends, so use it only with a hub you control, over your private network or HTTPS.

```mermaid
%%{init: {"flowchart": {"htmlLabels": false}, "themeVariables": {"fontFamily": "Arial", "fontSize": "14px"}}}%%
flowchart TD
    A["curl hub/entrar<br/>piped to bash"] --> B{"Linux or macOS,<br/>not root,<br/>Node 20+?"}
    B -- no --> X["Stops with<br/>the reason"]
    B -- yes --> C["Reads variables<br/>and past values"]
    C --> D{"Hub accepts<br/>the access key?"}
    D -- "no key given" --> E["Asks for it<br/>in the terminal"]
    E --> D
    D -- no --> X
    D -- yes --> F["Downloads the collector<br/>into ~/punk-office"]
    F --> G["Installs and starts<br/>the service"]
    G --> H["Machine appears<br/>in the office"]
```

### Manual installation

The same without `curl | bash`. Clone the repository on the machine. A collector has no npm dependencies, so `npm ci` is not needed.

Try it in the foreground first:

```bash
HUB=http://my-hub:4545 MACHINE=NITRO OFFICE_KEY=your-key node collector.js
```

Then install the service:

```bash
HUB=http://my-hub:4545 MACHINE=NITRO OFFICE_KEY=your-key ./deploy/linux/install.sh
HUB=http://my-hub:4545 MACHINE=SEXTA-FEIRA OFFICE_KEY=your-key ./deploy/macos/install.sh
```

Add `ALLOW_RUN=1` to let the office run agents there. The installers read `HUB`, `MACHINE`, `ALLOW_RUN`, `AGENTS_ROOT`, `CLAUDE_BIN`, `WINDOW_HOURS` and `OFFICE_KEY`. They do **not** remember earlier values: pass all of them again when you reinstall, or after moving the repository or switching Node versions. Remove with `./deploy/linux/uninstall.sh` or `./deploy/macos/uninstall.sh`.

### Updating and removing the hub

```bash
git pull
docker compose up -d --build
```

Then run `/entrar` again on each machine. `docker compose down` stops the hub and keeps its data; `docker compose down -v` also deletes the key, names and roles.

Older installations have `TAILSCALE_IP` in `.env`. It is still read when `BIND_IP` is not set, so there is nothing to change when updating.

After a reboot, Docker may start before the VPN has its address and fail to publish the port. Run `docker compose up -d` again. To avoid it, make the Docker service start after your VPN's service (for example `wg-quick@wg0`, `zerotier-one`, `netbird` or `tailscaled`), or set the `net.ipv4.ip_nonlocal_bind=1` sysctl.

## HTTPS, voice calls and phones

Browsers only give a page the microphone over HTTPS or on `localhost`. Everything else in the office works over plain HTTP inside the private network. Pick one of these options. Whichever you use, add the name you open to `ALLOWED_HOSTS` and run `docker compose up -d` again.

**Reverse proxy, any network.** Run a TLS reverse proxy on the hub that keeps the original `Host` header and sends `X-Forwarded-Proto: https`. [Caddy](https://caddyserver.com) does both by default. With a domain you own, a DNS record pointing a name to the hub's private address and the DNS challenge, you get a publicly trusted certificate without opening any port to the internet. Caddy needs the [DNS provider module](https://github.com/caddy-dns) of your DNS service, which the standard build does not include. A `Caddyfile` for Cloudflare DNS looks like this:

```
office.example.com {
	bind x.x.x.x
	tls {
		dns cloudflare {env.CF_API_TOKEN}
	}
	reverse_proxy 127.0.0.1:4545
}
```

Replace `x.x.x.x` with the same address as `BIND_IP`; without `bind`, Caddy listens on every interface. Then set `ALLOWED_HOSTS=my-hub:4545,office.example.com` and open `https://office.example.com`. Some routers and DNS resolvers refuse public names that point to private addresses; if the name does not resolve, check that.

**Tailscale serve, if you use Tailscale.** Enable MagicDNS and HTTPS certificates in your tailnet, then on the hub box:

```bash
tailscale serve --bg 4545
tailscale serve status
```

Add the `ts.net` name shown there to `ALLOWED_HOSTS`, restart, and open it with `https://`. If port 443 is already in use, add `--https=8443` and allow the name **with** that port. It stays visible to your tailnet only. **Do not use `tailscale funnel`**, which would publish the office to the internet.

**SSH tunnel, no certificate.** From the computer you sit at, run `ssh -L 4545:localhost:4545 you@hub`, then open http://localhost:4545.

## Using the office

### Rooms and characters

Each character is a session or a subagent. Subagents have dashed labels. The bubble says what it is doing, and a character in the reception is waiting for you. The bar at the top counts characters per room, and "O que está acontecendo" logs the changes. In the list on the left, agents are grouped by machine.

Open the page already focused on a room with `?sala=`: `reading`, `coding`, `running`, `thinking`, `meeting`, `external`, `waiting`, `idle` or `smoking`.

### Residents and pets

Residents are up to four people who are always in the office and, while off duty, are not counted as agents: they play in a band on the stage, visit the kitchen, reception, meeting room, library and smoking area, and mingle with the pets and the characters. While off duty they are not counted or listed; on duty they show up in both under their own name, but cannot be removed or renamed from the office. Without a config file there are none. One extra resident with `"role": "wanderer"` plays no instrument: he drifts around the office and the yard smoking, followed by a spotted dog (pet id `companion`). Up to four walking guests can be added with `"role": "helper"` (goes around offering help and breaks up pet fights) or `"role": "rebel"` (teases people and runs to watch pet fights).

Copy `residents.example.json` to `residents.json` in the hub's `DATA_DIR` (the project folder by default), or to `config/residents.json` when using Docker Compose. Both paths are ignored by git. Each resident has `name`, `partner`, `instrument` (`vocal`, `guitar`, `bass`, `drums`), `about`, `skin` (`light`, `tan`, `brown`, `dark`), `hairStyle` (`mohawk`, `spikes`, `twin`, `side`, `long`, `short`, `curly`, `wavy`, `coils`, `crop`), `hairColor` and `outfit` (`#rrggbb`), plus the optional flags `glasses` and `tee` (plain T-shirt instead of the punk jacket), `beard` (`goatee`, `full`) and `accent` (`#rrggbb`, neon trim color). The `pets` object renames animals by id: `cockatiel1`, `cockatiel2`, `tricolor`, `black`, `orange`, `blacktan`, `golden`, `malinois`, `cow`, `goat`, `companion` (only with a wanderer), each with `name` and `about`. Reload the page after editing.

Residents, the wanderer and the guests also take tasks. Click one to open their panel, pick a machine, a folder and a model, and write what you want done. While on duty, the resident leaves their usual routine and shows up in the office as a single working character with their name; when the task ends, they wait in the Reception until you open the chat. Each resident keeps their own memory across machines, which you can see, edit and delete in the panel. Without a hub (the public demo), clicking shows only their profile card.

The file is only sent to browsers that pass the access key; with `OFFICE_AUTH=off`, anyone who reaches the hub can read it.

### The smoking area

A finished session first rests in the break room. After 5 quiet minutes it steps outside to the Fumódromo. "Remover todos os fumantes" in the list clears them all at once.

### Agent panel, renaming and roles

Click a character, its name or its list entry. The panel shows the machine, role, project, model, situation, parent agent and latest actions. Open "Editar nome e cargo", change "Nome" or "Cargo" and press "Salvar". An empty field restores the original.

![Side panel of an agent with its machine, role, project, latest actions and rename form](docs/screenshots/agent-panel.png)

### Filters

"Filtrar agentes", above the list, narrows the office by machine (several can be picked), by situation ("Trabalhando", "Esperando você", "Parado / fumando") and by a search over name, role and project. A banner at the top shows that a filter is on; "Limpar" removes it. The machine choice is remembered and written to the address (`?maquina=NITRO`), so you can bookmark it.

![The office filtered to two machines, with the filter banner on top](docs/screenshots/filters.png)

### Chat

Press "Abrir chat" in the agent panel.

![Chat window with a conversation that has headings, a diagram, a table and code](docs/screenshots/chat.png)

The chat shows the text of the conversation: what was asked and what the agent answered, up to the last 50 messages found in the last 12 MB of the transcript, each cut at 20,000 characters and the whole conversation at 200,000. Tool calls and their results are not part of it. Answers show up while they are written. `Enter` sends, `Shift+Enter` breaks the line, "Ampliar" widens the window.

What happens when you send something depends on the agent:

| Agent | Behaviour |
| --- | --- |
| Session you opened in a terminal | A **copy** is created with the same context, named after the original plus "(chat)". Your terminal session is not changed, and the conversation goes on with the copy |
| Agent launched from the office, or a copy made by it | Continues its own conversation |
| Subagent | Read only |

The copy has its own conversation but works in the **same folder**, so it can change the same files. Sending requires `ALLOW_RUN` on the agent's machine and a session folder equal to or inside its `AGENTS_ROOT`; otherwise the chat is read only. While an agent is answering, you wait or press "Parar agente" in its panel.

### Diagrams and images

Answers are rendered as Markdown: headings, lists, tables, links, code with a copy button and Mermaid diagrams. Click a diagram or an image to enlarge it. When a diagram cannot be drawn, its source is shown. HTML in the text is not interpreted, and remote images show as links.

Thumbnails appear for images attached to the conversation, screenshots returned by tools, and PNG, JPEG, GIF or WebP files the agent mentions, when the file is inside `AGENTS_ROOT` or the session folder. Up to 5 MB each, read from the agent's machine on demand, even with `ALLOW_RUN=0`. No SVG files.

### Models

The "Modelo" selector (Opus, Sonnet, Haiku, Fable) applies from the next message to that agent, calls included, and is saved on the hub. "Manter o atual" passes no model to the CLI. Which models you can use depends on your Claude Code account.

### Voice call

In the chat, press "Ligar". The first time, the page explains where your audio goes and asks you to confirm.

![Voice call in progress, showing the recognised text](docs/screenshots/call.png)

- The recognised text shows while you speak and is **sent without a confirmation step** after a silence (1.8 s by default), or when you press "Enviar".
- "Segurar para falar" (hold to talk) is available as a microphone mode.
- The answer is read sentence by sentence as it arrives. Reading stops after about 900 characters; code, tables and diagrams are not read.
- "Silenciar", "Pular fala" and "Desligar" mute, skip and hang up.
- Under "Voz" you choose voice, speed, pitch and silence time, optionally for that agent only. It is saved in the browser.

It needs a browser with speech recognition and synthesis (Chrome, Edge, Safari) and a [secure context](#https-voice-calls-and-phones). The call listens and speaks in Brazilian Portuguese.

**Privacy:** speech recognition is done by the browser vendor's service. In Chrome, your microphone audio is sent to Google for transcription. Other browsers may use their own vendor's cloud.

### Launching agents

"+ Novo agente" asks for a name, a role, a machine, a project folder (those directly under the machine's `AGENTS_ROOT`), a model and a task. Only machines with `ALLOW_RUN` can be picked.

![Form to launch a new agent, with machine, project folder, model and task](docs/screenshots/new-agent.png)

The chosen machine runs the `claude` CLI in non-interactive mode, with `--permission-mode auto` and `--permission-prompts none`. The role goes into the system prompt and the task to standard input. The process stays open after answering (10 idle minutes, at most 4 idle per machine), which makes the next messages faster. Each machine runs up to 4 agents at a time, counting chat answers, with no time limit. "Parar agente" stops one, and the panel shows its final answer or error.

### Removing agents

"Remover" in the panel, the "×" in the list and "Remover todos os fumantes" hide agents from the office, after a confirmation. No conversation is deleted or changed, and an agent comes back if its transcript gets new activity. An agent running from the office is stopped first; removing a session also takes its idle subagents. A session open in your terminal keeps running.

## On a phone

On screens up to 760 px wide, or on short touch screens held sideways, the office switches layout:

- The list becomes a bottom sheet. Drag its bar up or down, or use "Mapa" and "Lista".
- One finger moves the view, two fingers zoom and rotate, "⌂" goes back to the initial view.
- Panel, chat, call and new agent form take the whole screen.
- The activity log and the controls help are hidden, and shadows are off.

Open it with the [HTTPS address](#https-voice-calls-and-phones) to use voice. The phone must be on the private network.

<p>
  <img src="docs/screenshots/phone-office.png" alt="The office on a phone, with the agent list as a bottom sheet" width="320">
  <img src="docs/screenshots/phone-chat.png" alt="The chat on a phone" width="320">
</p>

## Controls

| Action | Mouse and keyboard | Touch |
| --- | --- | --- |
| Agent details | Click the character, its name or the list | Tap |
| Rotate | Drag | Two fingers |
| Move | Right button and drag | One finger |
| Zoom | Scroll | Pinch |
| Close the panel | `Esc` | "Fechar" |
| Initial view | `H` or "Vista inicial" | "⌂" |
| New agent | "+ Novo agente", bottom right | "+ Novo agente", top right |

## Configuration

Hub and single machine (`server.js`):

| Variable | Default | Purpose |
| --- | --- | --- |
| `HOST` | `127.0.0.1` | Address to listen on. `0.0.0.0` inside the container |
| `PORT` | `4545` | Port |
| `ALLOWED_HOSTS` | empty | Extra `Host` values accepted, comma separated. `localhost` and `127.0.0.1` are always accepted |
| `DATA_DIR` | project folder | Where `office.key`, `overrides.json` (names, roles, models) and `removed.json` are stored. `/data` in Docker |
| `RESIDENTS_FILE` | `DATA_DIR/residents.json` | Residents and pet names. Compose sets it to `/config/residents.json`, mounted from `./config` |
| `EMBEDDED` | enabled | `0` stops the server from reading this computer's own sessions. `0` in Docker |
| `ALLOW_RUN` | enabled | Sessions of the server's own computer: `0` disables launching and messaging |
| `OFFICE_KEY` | generated | Access key. Takes precedence over `DATA_DIR/office.key` |
| `OFFICE_AUTH` | on | `off` disables the access key |
| `BIND_IP` | required by Compose | Private address the hub port is published on. The old name `TAILSCALE_IP` is accepted when it is not set |

Collector (`collector.js`):

| Variable | Default | Purpose |
| --- | --- | --- |
| `HUB` | required | Hub address, for example `http://my-hub:4545` |
| `OFFICE_KEY` | empty | Access key of the hub |
| `MACHINE` | host name | Label shown in the office |
| `ALLOW_RUN` | `0` | `1` lets the hub launch and message agents on this machine |

Both, for the sessions read and the agents run on that machine:

| Variable | Default | Purpose |
| --- | --- | --- |
| `AGENTS_ROOT` | `~/dev` | Agents can only start in folders inside it |
| `CLAUDE_BIN` | `claude` | Path to the CLI |
| `WINDOW_HOURS` | `3` | How long a quiet session stays in the office |
| `WARM_MINUTES` | `10` | How long the process of a conversation stays open when unused. Not written by the service installers |

## Security model

**punk-office has one shared access key and no user accounts.** Whoever has the key has access to your machines.

The key is **on by default**. On the first start the hub generates one, prints it once and stores it in `DATA_DIR/office.key`, readable only by its user. The browser asks for it on a login screen and keeps a cookie; collectors send it in a header. After 20 wrong attempts an address is refused for up to 5 minutes.

```bash
cat office.key
docker compose exec hub cat /data/office.key
```

To replace it, delete the file (or change `OFFICE_KEY`), restart the hub, and give the new key to every browser and machine.

With the key, someone can:

- See all agents, rename them and **read the text of their conversations**, on every machine, including those with `ALLOW_RUN=0`. Conversations often contain code, paths and secrets.
- On every machine with `ALLOW_RUN=1`, **run commands as your user** by launching or messaging an agent.
- Register a fake machine, or pose as one of yours and receive the tasks meant for it.

**Turning the key off** (`OFFICE_AUTH=off`) gives all of the above to anything that can reach the hub: every device on the private network and every user or program on the hub box. On a single machine, every local account. Do it only if that is really what you want.

Also:

- Over plain HTTP the key travels unencrypted unless a VPN carries the traffic.
- Whoever controls the hub, or the address in `HUB`, can read conversations from your collectors and run agents where `ALLOW_RUN=1`.
- `AGENTS_ROOT` limits where an agent starts, not what it can reach. This is not a sandbox.
- Never expose the office to the internet: no Funnel, public proxy, router port forward or `0.0.0.0` on the host.
- Keep `ALLOW_RUN=0` wherever you do not need it, and narrow who reaches the hub with the access rules of your network or firewall.

The full threat model is in [SECURITY.md](SECURITY.md).

**Upgrading from a version without the key:** update the hub, read the key, run `/entrar` again on each machine and type the key once in each browser. Collectors that do not send it are refused.

## How it works

```mermaid
%%{init: {"flowchart": {"htmlLabels": false}, "themeVariables": {"fontFamily": "Arial", "fontSize": "14px"}}}%%
flowchart TD
    A[("~/.claude/projects<br/>transcripts of<br/>each machine")] --> B["Collector scans<br/>every 1.5 s"]
    B --> C{"Changed inside<br/>the time window?"}
    C -- no --> X["Not in the office"]
    C -- yes --> D["Read the file end,<br/>derive activity"]
    D -. unreadable line .-> Y["Line skipped"]
    D --> E["POST /api/collect<br/>with the key,<br/>over the private network"]
    E -. hub unreachable<br/>or key refused .-> Z["Collector retries"]
    E --> F["Hub merges<br/>machines, names<br/>and roles"]
    F -. silent for 15 s .-> G["Machine leaves<br/>the office"]
    F --> I{"Browser logged in<br/>with the key?"}
    I -- no --> M["Login screen"]
    M --> I
    I -- yes --> H["Each activity<br/>has a room"]
    H --> J["Panel, chat or<br/>voice call"]
    J --> K{"Host, origin, token<br/>and body valid?"}
    K -- no --> L["Refused"]
    K -- yes --> O["Command waits<br/>for the collector"]
    O -. no reply in time .-> P["Error shown"]
    O -- read conversation --> T["Collector returns<br/>text and images"]
    T --> J
    O -- launch or message --> Q{"ALLOW_RUN on,<br/>allowed folder,<br/>free slot?"}
    Q -- no --> P
    Q -- yes --> R{"Terminal session?"}
    R -- yes --> S["claude CLI<br/>on a copy"]
    R -- no --> U["claude CLI:<br/>new or resumed"]
    S --> W["Partial text pushed<br/>to hub and browser"]
    U --> W
    W --> J
    S --> A
    U --> A
```

On a single machine the collector runs inside the server, with no network request between them. More detail in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Troubleshooting

**The hub's name does not resolve.** Names depend on your network: a VPN DNS feature (such as MagicDNS in Tailscale), your own DNS record or a `hosts` file entry. Meanwhile the hub's address works over HTTP, if it is in `ALLOWED_HOSTS`.

**The page keeps connecting and never opens.** That device is not on the private network, the VPN is off on it, or an access rule or firewall blocks it. No command on the office side fixes this: join the device to the network.

**Blank page or `403`.** The name in the address bar is not in `ALLOWED_HOSTS`. Add it exactly as typed (with the port when it is not 80 or 443) and run `docker compose up -d`.

**The call says it needs a secure connection, or the microphone is never asked for.** You are on plain HTTP. See [HTTPS](#https-voice-calls-and-phones). If it is HTTPS, allow the microphone in the site settings.

**The collector is refused without the key.** Its log shows `Chave de acesso ausente ou incorreta`. Run `/entrar` again, or the installer with `OFFICE_KEY=...`. After many wrong attempts wait 5 minutes.

**Where are the collector logs?**

```bash
journalctl --user -u punk-office-collector -f
tail -f ~/Library/Logs/punk-office-collector.log
```

**`the systemd user session is not reachable`.** You are in a shell obtained with `su` or `sudo`. Log in directly, or by SSH, as your own user.

**The Linux machine leaves the office when you log out.** Enable linger: `sudo loginctl enable-linger "$USER"`.

**`~/punk-office already exists and was not created by this command`.** You have a folder with that name, for example a clone. Move it, or use the [manual installation](#manual-installation).

**`Node.js 20 or newer is required`.** Install or upgrade Node. With nvm, run the command from an interactive shell. After switching Node versions, run `/entrar` again.

**A machine or session does not appear.** The session has been quiet longer than `WINDOW_HOURS`; or two machines use the same `MACHINE` name; or the collector is stopped.

**The chat is read only.** The agent is a subagent, its machine has `ALLOW_RUN=0`, or the session folder is outside `AGENTS_ROOT`. The chat says which.

**An agent cannot be launched.** `claude` must be installed and signed in for that user. Set `CLAUDE_BIN` if the service cannot find it. Services do not load your shell profile.

**Forgot the key.** Read `office.key`, or delete it and restart the hub to get a new one.

## Limitations

- The transcript format is undocumented. Any Claude Code release can break states, the chat, or hide characters. Do not use the office as an audit log or to confirm that an agent stopped.
- A permission prompt waiting on screen is not recorded in the transcript, so the character stays in the room of that tool. It cannot be approved from the office.
- Messaging never types into a terminal session that is already open.
- Only the end of each transcript is read, and a session silent for 30 minutes counts as idle even with an action pending.
- Times come from each machine's clock. Clocks out of sync shift when a character goes out to smoke.
- Launched agents' answers live in memory. A collector stopped normally signals its agents to stop; if killed by force, they keep running.
- Agents launched by a service get the service's environment, not your interactive shell's.
- Voice depends on the browser and its transcription service, and can mishear an instruction. The interface and the voice are in Brazilian Portuguese only.
- Windows has not been tested; stopping agents relies on POSIX process groups.

## Contributing and license

Bug reports and pull requests are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md), [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and the [Code of Conduct](CODE_OF_CONDUCT.md). Report security problems privately, as described in [SECURITY.md](SECURITY.md).

[MIT](LICENSE), by Samuel Ramos (samuelrmsdev@gmail.com). Not affiliated with, endorsed by or sponsored by Anthropic.
