# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [Semantic Versioning](https://semver.org/).

punk-office is not affiliated with Anthropic.

## [Unreleased]

### Added

- Clicking an agent, a resident or a pet makes the camera follow it up close, until you press Escape, drag the view away or use the stop button.
- Characters that breathe, blink, type, read, talk in pairs, drink coffee and raise a hand when they are waiting for you.
- A distinct light and set of props for every room, activity screens on the monitors, soft shadows and neon glow.
- Synthesized ambient sound: one soundscape for the whole office and one for each focused room, a chime when an agent starts waiting, muted by default.
- Weather in the yard: rain that comes and goes, puddles and lightning, with a switch to turn the rain off.
- Ten pets that roam the whole office and yard: two cockatiels, three cats, three dogs, a baby goat and a mini cow. They play, fight, make up, bother the characters and have their own sounds; click one to meet it, or hide them all with a switch.
- Optional residents from a private `residents.json`: people who play in a synthesized punk band on the stage, visit the rooms, mingle with pets and characters, and can rename the pets.
- An optional wanderer resident who drifts around the office smoking, followed by a spotted dog.
- Walking guests (`helper` and `rebel` roles), curly hair, glasses and plain T-shirt options.
- Beards, three more hairstyles and a separate neon accent color.
- Residents, the wanderer and guests take tasks: click one to choose a machine, folder and model. They work as a single character with their own look, wait in the Reception until you read the result, and keep a memory you can view, edit and delete.
- Remove agents from the detail panel or the list, and clear the smoking area in one action. Removal only hides them; an agent returns when its transcript gets new activity.
- Model choice (keep current, Opus, Sonnet, Haiku, Fable) per agent in the chat and when creating an agent.
- Voice settings: voice, speed, pitch, silence before sending, push-to-talk and a test button, saved in the browser and optionally per agent.
- Markdown and Mermaid diagrams in the chat, with code copy buttons, click to enlarge and a wide view.
- Images in the chat: attachments, screenshots and local image files the agent mentions, served from the machine of the agent.
- Access key for the hub, with a login screen in the browser and `OFFICE_KEY` for collectors.
- One-command join for another machine (`curl -fsSL http://<hub>/entrar | bash`), with update and removal.
- Filters by machine and situation, and search by name, role or project.
- Phone layout with a bottom sheet for the agent list and full-screen panel, chat and call.
- Detailed guides in English and Portuguese, with screenshots, multi-machine setup over a private VPN and troubleshooting.

### Changed

- The hub works with any VPN or private network. The Compose variable `TAILSCALE_IP` is now `BIND_IP`; the old name is still accepted, so existing `.env` files keep working.
- The access key is on by default. When upgrading, give it to every collector and browser, or set `OFFICE_AUTH=off`.
- Panels have a brutalist style with a single surface level: sections are separated by spacing, headings and thin dividers, the left side is one column, and the rename form opens from "Editar nome e cargo".
- Claude processes stay running between messages and partial text is streamed to the page, so follow-up replies arrive much sooner. Calls speak sentence by sentence and ask for short spoken answers.
- Collectors receive commands through a long-poll and push replies as they happen.
- Voice capture is continuous and sends only after a pause or when you press Enviar.

## [0.1.0] - 2026-12-22

First public release.

### Added

- Dark punk 3D office in the browser, built with Three.js.
- Live view of local Claude Code sessions and subagents, read from the transcripts in `~/.claude/projects`.
- Characters move to the room that matches what each agent is doing, walking through the corridors and sitting down to work.
- Break areas for quiet sessions: a lounge and, after a few minutes, an outdoor smoking area.
- Rename agents and give them roles, saved across restarts.
- Launch new agents from the office with a name, role, project folder and task.
- Stop agents launched from the office and read their answer or error.
- Server bound to `127.0.0.1` by default, with host, origin and token checks.
- Chat with an agent from the page: read its conversation and send instructions. Terminal sessions are answered by a copy, subagents are read only.
- Voice call with an agent, using the speech recognition and synthesis of the browser.
- Multi-machine mode: a hub that gathers agents from several machines, each labelled with its origin, and a collector that runs on each of them.
- Launching and messaging agents on a chosen machine, opt-in per collector.
- Docker image and Compose file for the hub, published on a private network address and the host loopback.
- Collector service installers for macOS (launchd) and Linux (systemd).
