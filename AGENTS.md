# AGENTS.md

Booking service ("Календарь звонков"), a simplified Cal.com. The scenario, booking rules and API plan are in README.md.

## Commands

The toolchain is pinned in `mise.toml` (node, pnpm, hk, pitchfork). Run everything through mise:

- `mise run install` runs `pnpm install`, `hk install --mise` and `mise run e2e:install` (downloads headless Chromium for Playwright). Run it explicitly: `mise install` only triggers it through the `postinstall` hook when it actually installs a tool.
- `mise run check` runs every check: `check:generated` first, then Biome lint, `tsc`, Vitest, build and the browser scenario (`e2e`). CI and the pre-push hook run the same command. It needs the Playwright browser from `mise run install`.
- `mise run e2e` builds the frontend and runs the one Playwright scenario (`e2e/`) in headless Chromium. It starts its own backend on port 3100 (`APP_NOW` fixed to Monday 08:00 МСК, `TZ=UTC`) and `vite preview` on port 4174 with `API_TARGET` pointing at it, so running dev servers are not touched. No API mocking, no reset endpoint, `workers: 1`. On a Linux machine without the browser's system libraries, run `e2e/node_modules/.bin/playwright install-deps chromium` once (needs sudo).
- `mise run generate` regenerates `spec/openapi.yaml`, the frontend SDK (`frontend/src/api/`), backend types (`backend/src/api/schema.gen.ts`) and the JSON copy of the OpenAPI document the backend validates requests with (`backend/src/api/openapi.gen.json`) from `spec/main.tsp`. `check:generated` reruns it and fails on any diff or untracked file.
- `mise run lint` and `mise run format` run Biome (check, or apply fixes)
- `mise run typecheck`, `mise run test`, `mise run build`
- one test: `pnpm --filter backend exec vitest run test/smoke.test.ts -t "<name>"` (frontend: `pnpm --filter frontend exec vitest run src/App.test.tsx -t "<name>"`)
- dev servers, in the foreground: `mise run dev:backend` (port 3000), `mise run dev:frontend` (port 5173)
- dev servers, in the background: `mise daemons start backend frontend`, `mise daemons ls`, `mise daemons logs <name>`, `mise daemons stop <name>`
- Docker image: `docker build -t call-calendar .`, `docker run --rm -e PORT=8080 -p 8080:8080 call-calendar`, then `scripts/smoke.sh http://localhost:8080` (also works against the deployed URL; it creates data). CI job `docker` runs the same.

## Layout

- pnpm workspace: `backend/` (Fastify 5, TS run directly via tsx), `frontend/` (Vite, React, Mantine), `e2e/` (Playwright, Chromium only), `spec/` (TypeSpec contract and generators, pinned to TypeScript 6 because `@hey-api/openapi-ts` 0.99 crashes on TypeScript 7; the rest stays on 7)
- `backend/src/app.ts` has `buildApp()`, which tests use through `app.inject()` without opening a port. `server.ts` only calls `listen`, on `PORT` (default 3000), with the clock fixed to `APP_NOW` (an ISO instant) when it is set.
- The Vite dev server (and `vite preview`) proxies `/api/*` to `API_TARGET` (default `http://localhost:3000`), with the `/api` prefix stripped.
- Production (`STATIC_DIR` set, as in the Docker image): `backend/src/production.ts` has `buildProductionApp()`, one Fastify process with the contract API under `/api` and the built frontend (`frontend/dist`) with an `index.html` fallback for client routes. The image runs `node src/server.ts` (Node type stripping, no tsx) with production dependencies only.
- Render MCP for deploys: `.mcp.json` reads the key from `RENDER_API_KEY`. Never commit a key.
- The contract `spec/main.tsp` is the source of truth. Never edit generated code by hand: change the contract and run `mise run generate`. The SDK gets its `/api` base URL from `frontend/src/api-config.ts` (hey-api `runtimeConfigPath`).

## Rules

- Commits follow Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`, `test:`, `ci:`, ...). The hk `commit-msg` hook enforces this.
- An implementation commit references the ticket it works on in its subject, e.g. `feat: book a free slot (#23)`. GitHub turns the number into a link, so the history shows which commit did which ticket.
- Never modify `.github/workflows/hexlet-check.yml`. It is excluded from Biome on purpose.
- Data lives in process memory. A restart resets it.
- Steps in `hk.pkl` call `node_modules/.bin/<tool>`, not `pnpm exec`. `pnpm exec` silently reinstalls dependencies and rewrites `pnpm-lock.yaml` while hk holds the other changes in its stash, and that breaks the commit.
- pnpm 12 blocks dependency build scripts. Allow a new one under `allowBuilds` in `pnpm-workspace.yaml`, or `pnpm install` fails with `ERR_PNPM_IGNORED_BUILDS`.
- Biome also formats Markdown and YAML. After editing docs or workflows, run `mise run format`.

## GitHub Actions agent

`.github/workflows/claude.yml` runs Claude Code (`@anthropic-ai/claude-code@2.1.348`, model `claude-sonnet-5-5`) when a trusted author writes `/claude`, `/oc` or `/opencode` in a new issue, PR or diff comment. The prompt is built in `.github/scripts/agent-run.sh`; the final message is posted back by `.github/scripts/agent-reply.sh`. In CI:

- Comments, issues and `gh` calls use `GH_TOKEN` (the workflow `GITHUB_TOKEN`).
- Push branches with the checkout credentials and open PRs with `GH_TOKEN="$AGENT_GITHUB_TOKEN" gh pr create`. Never push to `main`, never merge.
- Permission mode `dontAsk` with `.github/claude/settings.json`: questions are denied, edits stay inside the repo.

`.github/workflows/triage.yml` runs the `triage` skill on every new issue (`issues: opened`) from a trusted author, with the instruction in `.github/scripts/triage-run.sh`. It skips issues labelled `ready-for-agent`, `ready-for-human` or `wontfix`. It comments and sets `needs-info` or `needs-triage`, and never changes code.

`.github/workflows/review.yml` reviews every PR from this repo's branches by a trusted author, in a separate run with a read-only token and `.github/claude/review-settings.json`. The reviewer's script, permissions and criteria (`REVIEW.md`) come from the base branch; the PR head is checked out into `pr/` and read as data, with `--setting-sources user --strict-mcp-config --disable-slash-commands`, so the PR's `.claude/` hooks and settings never run next to the model key. Keep this rule for any new job that runs the model with a secret on PR code (see REVIEW.md, «Автоматизация и секреты»). A separate job posts the comment. The review never changes code; a human passes confirmed findings to the agent with `/oc` in the PR.

`.github/workflows/audit.yml` runs a daily Lighthouse audit (`schedule` `17 3 * * *` and `workflow_dispatch` with `report: live|training`). Actions collects the report into `$RUNNER_TEMP/audit` (artifact `audit-<run_id>-<attempt>`); the agent, instructed in `.github/scripts/audit-run.sh`, files an issue labelled `audit` only for a finding whose fingerprint `<!-- audit-finding: ... -->` is not in an existing issue, and writes the conclusion to the journal issue labelled `audit-log`. Only `contents: read` and `issues: write`, no `AGENT_GITHUB_TOKEN`. Never commit audit reports.

On a PR, `claude.yml` admits at most 3 agent runs (`AGENT_RUN_LIMIT`), counted from the Actions run history before the model is called. The `report` job posts `limit_exhausted`, `timeout`, `infra`, `agent_failed` or `cancelled` with the head SHA and the run link.

When you open a PR, fill every section of `.github/pull_request_template.md`: links to the request, spec, tickets and approval, `Closes #N`, checks with commands, run links and SHA, risk and rollback. Review feedback is fixed in the same PR branch.

## Origin

The app was moved here from the first project, [annatru-blov/ai-for-developers-project-386](https://github.com/annatru-blov/ai-for-developers-project-386). Its tracker still holds the agreed decisions; new issues go to this repo only.

- Spec (PRD and slice order): [386#18](https://github.com/annatru-blov/ai-for-developers-project-386/issues/18)
- Wayfinder map with the decisions so far: [386#2](https://github.com/annatru-blov/ai-for-developers-project-386/issues/2)
- Implementation tickets: [386#19](https://github.com/annatru-blov/ai-for-developers-project-386/issues/19)–[386#24](https://github.com/annatru-blov/ai-for-developers-project-386/issues/24), release-please [386#21](https://github.com/annatru-blov/ai-for-developers-project-386/issues/21), Docker and Render [386#29](https://github.com/annatru-blov/ai-for-developers-project-386/issues/29)
- Glossary and ADRs were copied as they are: `GLOSSARY.md`, `docs/adr/`.

A bare `#N` in `CHANGELOG.md` and in copied commit messages refers to the old repo.

## Agent skills

### Issue tracker

Issues live in GitHub Issues for annatru-blov/ai-for-developers-project-387, managed with the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default labels are used as-is: needs-triage, needs-info, ready-for-agent, ready-for-human, wontfix. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
