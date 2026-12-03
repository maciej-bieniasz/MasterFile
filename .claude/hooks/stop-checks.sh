#!/usr/bin/env bash
# Stop: lint + typecheck + testy przed zakończeniem pracy. Błąd → stderr + exit 2 (Claude nie kończy).
set -uo pipefail
input=$(cat)
# Druga próba zakończenia po zablokowaniu: przepuść, żeby nie zapętlić sesji (Claude opisze problem użytkownikowi).
[[ "$(printf '%s' "$input" | jq -r '.stop_hook_active // false')" == "true" ]] && exit 0
root="${CLAUDE_PROJECT_DIR:-$(pwd)}"
cd "$root" || exit 0
stamp="node_modules/.cache/claude-stop-checks.ok"
# Nic się nie zmieniło od ostatniego udanego sprawdzenia → nie powtarzaj (np. przy samych pytaniach).
if [[ -f "$stamp" ]] && [[ -z "$(find src drizzle scripts package.json vitest.config.mts eslint.config.mjs tsconfig.json -newer "$stamp" -type f -print -quit 2>/dev/null)" ]]; then
  exit 0
fi
run() {
  local name=$1; shift
  if ! out=$("$@" 2>&1); then
    echo "$name nie przechodzi – napraw przed zakończeniem pracy (nie osłabiaj testów):" >&2
    echo "$out" | tail -60 >&2
    exit 2
  fi
}
run "Lint (npm run lint)" npm run --silent lint
run "Typecheck (npm run typecheck)" npm run --silent typecheck
run "Testy (npm test)" npm test --silent
mkdir -p "$(dirname "$stamp")" && touch "$stamp"
exit 0
