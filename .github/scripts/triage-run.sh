#!/usr/bin/env bash
# Preliminary triage of a new issue. The instruction lives in this prompt; the issue text is
# read by the agent with gh and never becomes part of a shell command.
set -euo pipefail

if [ -z "${CLAUDE_CODE_OAUTH_TOKEN:-}" ] && [ -z "${ANTHROPIC_API_KEY:-}" ]; then
  echo "::error::Add the CLAUDE_CODE_OAUTH_TOKEN or ANTHROPIC_API_KEY secret."
  exit 1
fi
if [ -n "${CLAUDE_CODE_OAUTH_TOKEN:-}" ]; then
  unset ANTHROPIC_API_KEY
fi

prompt=$(cat <<PROMPT
You run in GitHub Actions for the repository ${GITHUB_REPOSITORY}, with no human to ask.
A new issue #${NUMBER} was opened. Do a preliminary triage of it; the maintainer makes the decisions.

1. Read AGENTS.md, docs/agents/ (tracker and triage labels), GLOSSARY.md and docs/adr/.
2. Read the issue: gh issue view ${NUMBER} --comments.
3. Check what the app already does in this area (README.md scenario and rules, spec/main.tsp,
   backend/src, frontend/src). Say where you looked and whether the request is already covered,
   contradicts an ADR or is out of scope.
4. Restate the user's need in the glossary's terms, without designing a solution.
5. List the questions about missing conditions the maintainer must answer before a spec
   (rules, edge cases, what must keep working). Number them and give your recommended answer to each.
6. Set exactly one label with gh issue edit ${NUMBER} --add-label:
   needs-info if questions remain, otherwise needs-triage. Never set ready-for-agent yourself.
7. Suggest the next step, for example "/oc запусти скилл to-spec по обсуждению этого issue" once the
   questions are answered.

Do not change files, do not create branches, issues or pull requests.
Your final message is posted as the triage comment: write it in the language of the issue.
PROMPT
)

# The triage skill sets disable-model-invocation, so it starts as a slash command.
claude -p "/triage ${prompt}" \
  --model claude-sonnet-5-5 \
  --permission-mode dontAsk \
  --settings .github/claude/settings.json \
  --disallowedTools Edit Write \
  --output-format json | tee "$RUNNER_TEMP/agent.json"
