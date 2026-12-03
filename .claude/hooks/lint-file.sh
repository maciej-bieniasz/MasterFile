#!/usr/bin/env bash
# PostToolUse (Edit|Write): ESLint dla edytowanego pliku. Błędy → stderr + exit 2 (Claude je widzi i poprawia).
set -uo pipefail
input=$(cat)
file=$(printf '%s' "$input" | jq -r '.tool_input.file_path // empty')
[[ -z "$file" ]] && exit 0
case "$file" in *.ts|*.tsx|*.mts|*.mjs|*.js) ;; *) exit 0 ;; esac
root="${CLAUDE_PROJECT_DIR:-$(pwd)}"
case "$file" in "$root"/*) ;; *) exit 0 ;; esac   # tylko pliki tego repo
[[ -f "$file" ]] || exit 0
cd "$root" || exit 0
if ! out=$(npx --no-install eslint --no-warn-ignored "$file" 2>&1); then
  echo "ESLint zgłasza błędy w ${file#"$root"/} – popraw je przed dalszą pracą:" >&2
  echo "$out" >&2
  exit 2
fi
exit 0
