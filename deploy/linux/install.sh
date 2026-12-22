#!/usr/bin/env bash
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
. "$HERE/../common.sh"

[ "$(uname -s)" = Linux ] || fail "This installer is for Linux"
prepare

UNIT=punk-office-collector.service
CONFIG="$HOME/.config/punk-office"
UNITS="$HOME/.config/systemd/user"

case "$REPO$NODE_BIN" in
  *[\"\\%$]*) fail "The repository and node paths cannot contain quotes, backslashes, % or \$" ;;
esac

entry() {
  local text="$2"
  text="${text//\\/\\\\}"
  text="${text//\"/\\\"}"
  printf '%s="%s"\n' "$1" "$text"
}

mkdir -p "$CONFIG" "$UNITS"
(
  umask 077
  {
    entry PATH "$SERVICE_PATH"
    entry HUB "$HUB"
    entry MACHINE "$MACHINE"
    entry ALLOW_RUN "$ALLOW_RUN"
    entry AGENTS_ROOT "$AGENTS_ROOT"
    entry CLAUDE_BIN "$CLAUDE_BIN"
    entry WINDOW_HOURS "$WINDOW_HOURS"
    entry OFFICE_KEY "$OFFICE_KEY"
  } > "$CONFIG/collector.env"
  chmod 600 "$CONFIG/collector.env"
)

content="$(cat "$HERE/$UNIT")"
content="${content//__REPO__/$REPO}"
content="${content//__NODE__/$NODE_BIN}"
printf '%s\n' "$content" > "$UNITS/$UNIT"

systemctl --user daemon-reload
systemctl --user enable "$UNIT"
systemctl --user restart "$UNIT"

printf 'Collector installed for %s, reporting to %s\nLog: journalctl --user -u %s -f\n' "$MACHINE" "$HUB" "$UNIT"
printf 'To keep it running after you log out: sudo loginctl enable-linger "%s"\n' "$(id -un)"
