#!/usr/bin/env bash
# Posts the final message of the Claude Code run as a comment, with a link to the run.
set -euo pipefail

out="$RUNNER_TEMP/agent.json"
answer=""
if [ -s "$out" ]; then
  answer=$(jq -r '.result // empty' "$out" 2>/dev/null || true)
fi
if [ -z "$answer" ]; then
  answer="The agent finished without an answer, see the run log."
fi

printf '%s\n\n---\n[Run in Actions](%s)\n' "$answer" "$RUN_URL" > "$RUNNER_TEMP/reply.md"
gh issue comment "$NUMBER" --repo "$GITHUB_REPOSITORY" --body-file "$RUNNER_TEMP/reply.md"
