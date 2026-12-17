#!/usr/bin/env bash
# Makes sure the audit labels exist and finds (or opens) the one journal issue the audit writes
# every run's conclusion to. Prints its number to $GITHUB_OUTPUT.
set -euo pipefail

label() {
  gh label create "$1" --repo "$GITHUB_REPOSITORY" --color "$2" --description "$3" 2>/dev/null || true
}
label audit "0E8A16" "Finding of the scheduled audit"
label audit-log "C5DEF5" "Journal of the scheduled audit"
label training "FEF2C0" "Training data: not a confirmed defect of the app"
label needs-triage "EDEDED" "Maintainer needs to evaluate this issue"

number=$(gh issue list --repo "$GITHUB_REPOSITORY" --label audit-log --state open --limit 1 \
  --json number --jq '.[0].number // empty')
if [ -z "$number" ]; then
  url=$(gh issue create --repo "$GITHUB_REPOSITORY" --label audit-log \
    --title "Журнал аудита производительности" \
    --body "Сюда воркфлоу \`audit.yml\` пишет вывод каждого прогона: что проверялось, найденные проблемы или их отсутствие, ссылки на созданные задачи и на прогон. Полный отчёт лежит в артефакте прогона (30 дней), ключевые значения повторяются в комментарии и в задаче.")
  number=${url##*/}
fi
echo "Journal issue: #$number"
echo "number=$number" >> "$GITHUB_OUTPUT"
