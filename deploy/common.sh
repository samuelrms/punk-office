shopt -u patsub_replacement 2>/dev/null || true

fail() {
  printf '%s\n' "$1" >&2
  exit 1
}

prepare() {
  [ "$(id -u)" -ne 0 ] || fail "Run this as your own user, not as root."

  HUB="${HUB:-}"
  MACHINE="${MACHINE:-}"
  ALLOW_RUN="${ALLOW_RUN:-0}"
  AGENTS_ROOT="${AGENTS_ROOT:-$HOME/dev}"
  WINDOW_HOURS="${WINDOW_HOURS:-3}"
  OFFICE_KEY="${OFFICE_KEY:-}"

  case "$HUB" in
    http://?* | https://?*) ;;
    *) fail "Set HUB to the hub address, for example HUB=http://my-hub:4545" ;;
  esac
  [ -n "$MACHINE" ] || fail "Set MACHINE to the name shown in the office, for example MACHINE=SEXTA-FEIRA"
  case "$ALLOW_RUN" in
    0 | 1) ;;
    *) fail "ALLOW_RUN must be 0 or 1" ;;
  esac

  case "$OFFICE_KEY" in
    *[![:graph:]]*) fail "OFFICE_KEY cannot contain spaces or control characters" ;;
  esac

  NODE_BIN="$(command -v node || true)"
  [ -n "$NODE_BIN" ] || fail "node was not found in PATH"
  "$NODE_BIN" -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 20 ? 0 : 1)' || fail "Node.js 20 or newer is required"

  CLAUDE_BIN="$(command -v "${CLAUDE_BIN:-claude}" || true)"
  if [ -z "$CLAUDE_BIN" ]; then
    [ "$ALLOW_RUN" = 0 ] || fail "claude was not found; set CLAUDE_BIN to its full path"
    CLAUDE_BIN=claude
  fi

  REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
  [ -f "$REPO/collector.js" ] || fail "collector.js was not found in $REPO"

  SERVICE_PATH="$(dirname "$NODE_BIN")"
  case "$CLAUDE_BIN" in
    /*) SERVICE_PATH="$SERVICE_PATH:$(dirname "$CLAUDE_BIN")" ;;
  esac
  SERVICE_PATH="$SERVICE_PATH:$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"

  local value
  for value in "$HUB" "$MACHINE" "$AGENTS_ROOT" "$WINDOW_HOURS" "$CLAUDE_BIN" "$REPO" "$SERVICE_PATH"; do
    case "$value" in
      *$'\n'*) fail "Values cannot contain line breaks" ;;
    esac
  done
}
