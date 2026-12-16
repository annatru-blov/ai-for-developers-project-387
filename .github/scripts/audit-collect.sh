#!/usr/bin/env bash
# Collects the input of the audit into $AUDIT_DIR (outside the working tree):
#   live      Lighthouse on $APP_URL, after waking the app (Render free tier sleeps);
#   training  the prepared training report .github/audit/training-lighthouse.json.
# An unreachable app is not an error of the workflow: it is recorded as "no data" for the agent.
set -euo pipefail

mkdir -p "$AUDIT_DIR"
meta="$AUDIT_DIR/collect.json"

if [ "$MODE" = "training" ]; then
  cp .github/audit/training-lighthouse.json "$AUDIT_DIR/lighthouse.report.json"
  jq -n '{mode: "training", reachable: null, note: "Учебный отчёт из репозитория, приложение не проверялось"}' > "$meta"
  exit 0
fi

if [ -z "${APP_URL:-}" ]; then
  echo "::error::Set the APP_URL repository variable (Settings → Secrets and variables → Actions → Variables)."
  exit 1
fi

case "$APP_URL" in
  https://*) ;;
  *)
    echo "::error::APP_URL must start with https://, got: $APP_URL"
    exit 1
    ;;
esac

# Wake the app: a sleeping Render service answers in 15–60 s.
status=000
for attempt in 1 2 3 4 5 6; do
  status=$(curl -s -o /dev/null -w '%{http_code}' --max-time 60 "${APP_URL%/}/api/health" || true)
  echo "Health check $attempt: $status"
  [ "$status" = "200" ] && break
  sleep 10
done

if [ "$status" != "200" ]; then
  echo "::warning::$APP_URL did not answer (last status $status): the audit has no data."
  jq -n --arg url "$APP_URL" --arg status "$status" \
    '{mode: "live", url: $url, reachable: false, health_status: $status}' > "$meta"
  exit 0
fi

# Lighthouse exits non-zero on a runtime error; the summary reads runtimeError from the report.
npx --yes lighthouse@13.8.0 "$APP_URL" \
  --only-categories=performance,accessibility,best-practices,seo \
  --output=json --output=html --output-path="$AUDIT_DIR/lighthouse" \
  --chrome-flags="--headless=new --no-sandbox" --quiet || echo "::warning::Lighthouse exited with $?"

jq -n --arg url "$APP_URL" '{mode: "live", url: $url, reachable: true, health_status: "200"}' > "$meta"
