#!/usr/bin/env bash
# Builds the prompt from the comment and runs Claude Code once. The comment text arrives
# in environment variables and never becomes part of a shell command.
set -euo pipefail

if [ -z "${CLAUDE_CODE_OAUTH_TOKEN:-}" ] && [ -z "${ANTHROPIC_API_KEY:-}" ]; then
  echo "::error::Add the CLAUDE_CODE_OAUTH_TOKEN or ANTHROPIC_API_KEY secret."
  exit 1
fi
# With both set, the API key would win; keep only the subscription token.
if [ -n "${CLAUDE_CODE_OAUTH_TOKEN:-}" ]; then
  unset ANTHROPIC_API_KEY
fi

kind="issue"
if [ "$IS_PR" = "true" ]; then
  kind="pull request"
fi

where=""
if [ -n "${COMMENT_PATH:-}" ]; then
  where="The comment is on line ${COMMENT_LINE:-?} of ${COMMENT_PATH} in the pull request diff."
fi

prompt=$(cat <<PROMPT
You run in GitHub Actions for the repository ${GITHUB_REPOSITORY}, with no human to ask.
${COMMENT_AUTHOR} called you in a comment on ${kind} #${NUMBER}. ${where}

Before you work, read AGENTS.md and docs/agents/, then read the ${kind} with its whole discussion:
gh issue view ${NUMBER} --comments (for a pull request also gh pr view ${NUMBER} --comments and gh pr diff ${NUMBER}).
The project skills are loaded; when the comment names a skill, run it.

Rules:
- Your final message is posted as the reply comment, so write it for the people in the discussion, in the language of the comment.
- Publish issues and comments with gh (GH_TOKEN is already set).
- To change code, work on a new branch (or the pull request branch), run mise run check, commit with Conventional Commits,
  git push, and open a pull request with: GH_TOKEN="\$AGENT_GITHUB_TOKEN" gh pr create.
- Never push to main and never merge.

The comment:
${COMMENT_BODY}
PROMPT
)

# Skills such as to-spec, to-tickets and implement-spec set disable-model-invocation: the model
# cannot start them, only a slash command at the start of the prompt can. When the comment asks
# for such a skill ("скилл to-spec", "skill to-spec" or "/to-spec"), the prompt starts with that
# command. A skill name merely mentioned in the text starts nothing. Longest name first, so
# implement-spec wins over implement.
skill=""
for name in $(grep -l '^disable-model-invocation: true' .claude/skills/*/SKILL.md \
  | xargs -n1 dirname | xargs -n1 basename | awk '{ print length, $0 }' | sort -rn | cut -d' ' -f2); do
  if printf '%s' "$COMMENT_BODY" | grep -Eiq "((скилл|скил|skill)[[:space:]]+/?|(^|[[:space:]])/)${name}([^a-z-]|\$)"; then
    skill="$name"
    break
  fi
done
if [ -n "$skill" ]; then
  echo "Starting skill: $skill"
  prompt="/${skill} ${prompt}"
fi

claude -p "$prompt" \
  --model claude-sonnet-5-5 \
  --permission-mode dontAsk \
  --settings .github/claude/settings.json \
  --output-format json | tee "$RUNNER_TEMP/agent.json"
