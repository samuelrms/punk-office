#!/usr/bin/env bash
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
. "$HERE/../common.sh"

[ "$(uname -s)" = Darwin ] || fail "This installer is for macOS"
prepare

LABEL=com.punk-office.collector
TARGET="$HOME/Library/LaunchAgents/$LABEL.plist"
LOG="$HOME/Library/Logs/punk-office-collector.log"

xml() {
  local text="$1"
  text="${text//&/&amp;}"
  text="${text//</&lt;}"
  text="${text//>/&gt;}"
  printf '%s' "$text"
}

fill() {
  local value
  value="$(xml "$2")"
  content="${content//__$1__/$value}"
}

content="$(cat "$HERE/$LABEL.plist")"
fill NODE "$NODE_BIN"
fill REPO "$REPO"
fill PATH "$SERVICE_PATH"
fill HUB "$HUB"
fill MACHINE "$MACHINE"
fill ALLOW_RUN "$ALLOW_RUN"
fill AGENTS_ROOT "$AGENTS_ROOT"
fill CLAUDE_BIN "$CLAUDE_BIN"
fill WINDOW_HOURS "$WINDOW_HOURS"
fill LOG "$LOG"
fill OFFICE_KEY "$OFFICE_KEY"

mkdir -p "$HOME/Library/LaunchAgents" "$HOME/Library/Logs"
(umask 077; printf '%s\n' "$content" > "$TARGET")
chmod 600 "$TARGET"
plutil -lint "$TARGET" >/dev/null

launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
for attempt in 1 2 3 4 5; do
  launchctl bootstrap "gui/$(id -u)" "$TARGET" && break
  [ "$attempt" -lt 5 ] || fail "launchctl could not load $TARGET"
  sleep 1
done

printf 'Collector installed for %s, reporting to %s\nLog: %s\n' "$MACHINE" "$HUB" "$LOG"
