# Contributing to punk-office

[Português (Brasil)](CONTRIBUTING.pt-BR.md)

Thanks for helping. punk-office is a 3D office in the browser that shows your live Claude Code sessions, on one machine or on several over a private network. It is an independent project, not affiliated with, endorsed by or sponsored by Anthropic.

By taking part you agree to the [Code of Conduct](CODE_OF_CONDUCT.md). Security problems do not go into public issues: see [SECURITY.md](SECURITY.md).

## Setup

You need Node.js 20 or newer. The `claude` CLI is only needed to launch and message agents from the office.

```bash
npm ci
npm start
```

Open http://localhost:4545 and type the access key: it is printed on the first start and stored in `office.key`, which git ignores. Set `PORT` to use another port, for instance to keep your daily instance running while you work:

```bash
PORT=4600 npm start
```

There is no build step. The server runs on plain Node.js and the browser loads the files in `public/` as ES modules. Restart the server after changing server code; reload the page after changing `public/`.

[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) explains how data flows from the transcripts to the screen.

## Before opening a pull request

1. Run `npm run check`, which syntax-checks every JavaScript file. CI runs the same command.
2. There is no automated test suite yet, so exercise your change in the browser and say in the pull request what you did.
3. For visual changes, attach before and after screenshots, desktop and phone, using made-up data only.
4. Update `CHANGELOG.md` when users will notice the change.

## Ground rules

- Keep it small: no framework, no build tooling, and no new runtime dependency without discussing it in an issue first.
- No code comments. Prefer names and small functions that explain themselves.
- Follow the style of the file you are editing: ES modules, two spaces, single quotes, no semicolons.
- Commit messages in English, imperative mood.
- The interface text is currently in Brazilian Portuguese. Keep new strings consistent with it.
- One concern per pull request.

## Security expectations

Some changes need extra care because the server can start processes that edit files and run commands:

- The server must keep listening on `127.0.0.1` unless `HOST` says otherwise, keep rejecting unexpected `Host` values and keep the access key on by default.
- Routes that change state or return agent output must keep their access key, token and origin checks. Only the login page, `/healthz` and `/entrar` are public.
- Never spawn through a shell, and never let request data become a command line flag of its own.
- Text that comes from transcripts is untrusted. Put it in the page as text, never as HTML.
- Do not send more transcript content to the browser than the feature needs.

## Reporting bugs

Use the bug report form. The transcript format is undocumented, so include your Claude Code version. Remove project names, paths, prompts and any other private data from logs and screenshots before posting them.

## License

Contributions are released under the [MIT License](LICENSE).
