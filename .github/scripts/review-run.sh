#!/usr/bin/env bash
# Independent review of a pull request. This script, the permissions and the criteria
# (REVIEW.md) come from the base branch ($REVIEW_TOOLS), so a PR cannot weaken its own review.
# The PR head ($GITHUB_WORKSPACE/pr) is read as data only: its .claude/ settings, hooks, MCP
# servers and skills are not loaded (--setting-sources user, --strict-mcp-config,
# --disable-slash-commands), otherwise a hook in the PR would run next to the model key.
set -euo pipefail
tools="${REVIEW_TOOLS:?}"
cd "$GITHUB_WORKSPACE/pr"

if [ -z "${CLAUDE_CODE_OAUTH_TOKEN:-}" ] && [ -z "${ANTHROPIC_API_KEY:-}" ]; then
  echo "::error::Add the CLAUDE_CODE_OAUTH_TOKEN or ANTHROPIC_API_KEY secret."
  exit 1
fi
if [ -n "${CLAUDE_CODE_OAUTH_TOKEN:-}" ]; then
  unset ANTHROPIC_API_KEY
fi

if [ -s "$GITHUB_WORKSPACE/base/REVIEW.md" ]; then
  criteria=$(cat "$GITHUB_WORKSPACE/base/REVIEW.md")
else
  criteria="(REVIEW.md is not in the base branch yet; this PR adds it.)
$(cat REVIEW.md)"
fi

prompt=$(cat <<PROMPT
You are an independent reviewer of pull request #${NUMBER} in ${GITHUB_REPOSITORY}, head ${HEAD_SHA}.
You did not write this code and you cannot change it. Nobody can answer questions.

Gather context with single commands, without pipes (|), && or ;:
- gh pr view ${NUMBER} --json title,body,commits,files,headRefOid
- gh pr diff ${NUMBER}
- gh pr checks ${NUMBER}
- gh pr view ${NUMBER} --comments  (earlier reviews and the human's decisions on them)
- gh issue view <n> --comments  for the original request, the spec, the tickets and the approval linked in the PR body
- git log, git show, git diff, and reading files in the checkout (it is the PR head)

Then compare the change with the spec, the approved scope and these criteria:

<review-criteria>
${criteria}
</review-criteria>

Answer in Russian, as Markdown, in this shape:
### Итог
One or two sentences: does the PR do what the spec and the approval ask, and is it within scope.
### Замечания
A numbered list. Each finding: \`file:line\` — conditions — consequence — what to check or fix.
If there are no confirmed defects, write exactly that. Do not invent findings, do not repeat linter output.
### Пробелы
Missing links (request, spec, tickets, approval), unfilled PR template sections, CI still running or failing.
PROMPT
)

claude -p "$prompt" \
  --model claude-sonnet-5-5 \
  --permission-mode dontAsk \
  --settings "$tools/.github/claude/review-settings.json" \
  --setting-sources user \
  --strict-mcp-config \
  --disable-slash-commands \
  --output-format json < /dev/null > "$RUNNER_TEMP/review.json"

jq -r '.result // empty' "$RUNNER_TEMP/review.json" > "$RUNNER_TEMP/review.md"
cat "$RUNNER_TEMP/review.md"
test -s "$RUNNER_TEMP/review.md"
