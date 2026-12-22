#!/usr/bin/env bash
{
punk_office_join() {
  set -euo pipefail

  local hub=__HUB__
  local files=__FILES__
  local dir="$HOME/punk-office"
  local state="$dir/.join"

  fail() {
    printf 'punk-office: %s\n' "$1" >&2
    exit 1
  }

  saved() {
    [ -f "$state" ] || return 0
    local key value
    while IFS='=' read -r key value; do
      [ "$key" != "$1" ] || printf '%s' "$value"
    done < "$state"
  }

  local remove=0
  case "${1:-}" in
    '') ;;
    --remover) remove=1 ;;
    *) fail "unknown option $1 (the only option is --remover)" ;;
  esac

  local platform
  case "$(uname -s)" in
    Linux) platform=linux ;;
    Darwin) platform=macos ;;
    *) fail "only Linux and macOS are supported" ;;
  esac

  [ "$(id -u)" -ne 0 ] || fail "run this as your own user, not as root or with sudo"

  if [ "$remove" = 1 ]; then
    if [ ! -f "$state" ]; then
      printf 'Nothing to remove: no collector installed by this command in %s\n' "$dir"
      return 0
    fi
    bash "$dir/deploy/$platform/uninstall.sh" </dev/null
    rm -rf "$dir/lib" "$dir/deploy"
    rm -f "$dir/collector.js" "$dir/package.json" "$state"
    rmdir "$dir" 2>/dev/null || printf 'Kept %s because it has other files\n' "$dir"
    return 0
  fi

  if [ -e "$dir" ] && [ ! -f "$state" ] && { [ ! -d "$dir" ] || [ -n "$(ls -A "$dir")" ]; }; then
    fail "$dir already exists and was not created by this command; move it away and run again"
  fi

  command -v node >/dev/null 2>&1 || fail "Node.js 20 or newer is required and node was not found in PATH. Install it from https://nodejs.org (with nvm or similar, run this from an interactive shell) and run again"
  node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 20 ? 0 : 1)' || fail "Node.js 20 or newer is required, found $(node -v). Upgrade and run again"
  command -v curl >/dev/null 2>&1 || fail "curl was not found"

  if [ "$platform" = linux ]; then
    systemctl --user show-environment >/dev/null 2>&1 || fail "the systemd user session is not reachable; log in to this machine directly or by SSH as your own user and run again"
  fi

  local host machine allow root window claude candidate
  host="$(uname -n)"
  host="${host%%.*}"
  machine="${MACHINE:-$(saved MACHINE)}"
  machine="${machine:-$(printf '%s' "$host" | tr '[:lower:]' '[:upper:]')}"
  allow="${ALLOW_RUN:-$(saved ALLOW_RUN)}"
  allow="${allow:-0}"
  case "$allow" in
    0 | 1) ;;
    *) fail "ALLOW_RUN must be 0 or 1" ;;
  esac
  window="${WINDOW_HOURS:-$(saved WINDOW_HOURS)}"
  window="${window:-3}"

  root="${AGENTS_ROOT:-$(saved AGENTS_ROOT)}"
  if [ -z "$root" ]; then
    if [ -d "$HOME/dev" ]; then
      root="$HOME/dev"
    elif [ -d "$HOME/Documentos" ]; then
      root="$HOME/Documentos"
    else
      root="$HOME/Documents"
    fi
  fi

  claude="${CLAUDE_BIN:-}"
  if [ -z "$claude" ]; then
    claude="$(saved CLAUDE_BIN)"
    [ -x "$claude" ] || claude="$(command -v claude || true)"
  fi
  if [ -z "$claude" ]; then
    for candidate in "$HOME/.local/bin/claude" "$HOME/.claude/local/claude" "$HOME/.npm-global/bin/claude" /opt/homebrew/bin/claude /usr/local/bin/claude; do
      if [ -x "$candidate" ]; then
        claude="$candidate"
        break
      fi
    done
  fi
  if [ -n "$claude" ]; then
    claude="$(command -v "$claude" || true)"
    [ -n "$claude" ] || [ "$allow" = 0 ] || fail "CLAUDE_BIN does not point to an executable"
  fi
  if [ -z "$claude" ]; then
    [ "$allow" = 0 ] || fail "claude was not found; install Claude Code or set CLAUDE_BIN to its full path"
    printf 'Warning: claude was not found. Sessions still show up in the office, but this machine cannot run agents.\n' >&2
  fi

  local key status=""
  key="${OFFICE_KEY:-$(saved OFFICE_KEY)}"
  probe() {
    printf 'authorization: Bearer %s\n' "$key" | curl -s --max-time 20 -o /dev/null -w '%{http_code}' -H @- "$hub/auth" || true
  }
  status="$(probe)"
  if [ "$status" = 401 ] && [ -z "${OFFICE_KEY:-}" ] && { : </dev/tty; } 2>/dev/null; then
    printf 'This hub requires an access key.\nAccess key: ' >/dev/tty
    IFS= read -rs key </dev/tty || key=""
    printf '\n' >/dev/tty
    status="$(probe)"
  fi
  case "$status" in
    204) ;;
    401) fail "the hub refused the access key. Run: curl -fsSL $hub/entrar | OFFICE_KEY=your-key bash" ;;
    429) fail "too many wrong keys from this machine; wait a few minutes and run again" ;;
    *) fail "could not check the access key with $hub (status ${status:-none})" ;;
  esac

  local work file
  work="$(mktemp -d)"
  trap "rm -rf $(printf '%q' "$work")" EXIT
  for file in $files; do
    mkdir -p "$work/$(dirname "$file")"
    curl -fsS --max-time 60 "$hub/entrar/$file" -o "$work/$file" </dev/null || fail "could not download $file from $hub"
  done

  mkdir -p "$dir"
  (umask 077; : >> "$state")
  chmod 600 "$state"
  {
    printf 'MACHINE=%s\n' "$machine"
    printf 'ALLOW_RUN=%s\n' "$allow"
    printf 'AGENTS_ROOT=%s\n' "$root"
    printf 'WINDOW_HOURS=%s\n' "$window"
    printf 'CLAUDE_BIN=%s\n' "$claude"
    printf 'OFFICE_KEY=%s\n' "$key"
  } > "$state"
  rm -rf "$dir/lib" "$dir/deploy"
  cp -R "$work/." "$dir/"

  HUB="$hub" MACHINE="$machine" ALLOW_RUN="$allow" AGENTS_ROOT="$root" WINDOW_HOURS="$window" CLAUDE_BIN="$claude" OFFICE_KEY="$key" \
    bash "$dir/deploy/$platform/install.sh" </dev/null || fail "the service installer failed"

  if [ "$allow" = 1 ]; then
    printf '\nThe office CAN run agents on this machine, inside %s.\nTo disable: curl -fsSL %s/entrar | ALLOW_RUN=0 bash\n' "$root" "$hub"
  else
    printf '\nRead only: the office shows the sessions of this machine but cannot run agents on it.\nTo enable: curl -fsSL %s/entrar | ALLOW_RUN=1 bash\n' "$hub"
  fi
  printf 'To remove: curl -fsSL %s/entrar | bash -s -- --remover\n' "$hub"
}

punk_office_join "$@"
}
