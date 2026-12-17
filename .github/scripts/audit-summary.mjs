// Turns the Lighthouse report in the audit directory into what the agent reads:
//   findings.json  status (ok | no-data), scores and every failed audit with a stable fingerprint;
//   summary.md     the same for people, saved in the artifact next to the full report.
// Usage: node .github/scripts/audit-summary.mjs <audit dir>
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2];
const collect = JSON.parse(readFileSync(join(dir, "collect.json"), "utf8"));
const reportPath = join(dir, "lighthouse.report.json");
const report = existsSync(reportPath) ? JSON.parse(readFileSync(reportPath, "utf8")) : null;

// Only audits that pass or fail; informative and manual ones are not findings.
const SCORED = new Set(["binary", "numeric", "metricSavings"]);
const THRESHOLD = 0.9;

const training = collect.mode === "training";
const source = training ? "training/lighthouse" : "lighthouse";

let status = "ok";
let reason = "";
if (collect.reachable === false) {
  status = "no-data";
  reason = `приложение не ответило на /api/health (статус ${collect.health_status})`;
} else if (!report) {
  status = "no-data";
  reason = "Lighthouse не создал отчёт";
} else if (report.runtimeError) {
  status = "no-data";
  reason =
    `ошибка Lighthouse: ${report.runtimeError.code} ${report.runtimeError.message ?? ""}`.trim();
} else if (Object.values(report.categories).every((c) => c.score === null)) {
  status = "no-data";
  reason = "в отчёте нет ни одной оценки";
}

const categories = {};
const findings = [];
if (status === "ok") {
  for (const [id, category] of Object.entries(report.categories)) {
    categories[id] = category.score === null ? null : Math.round(category.score * 100);
    for (const ref of category.auditRefs) {
      const audit = report.audits[ref.id];
      if (!audit || !SCORED.has(audit.scoreDisplayMode)) continue;
      if (audit.score === null || audit.score >= THRESHOLD) continue;
      findings.push({
        fingerprint: `${source}/${audit.id}`,
        audit: audit.id,
        category: id,
        weight: ref.weight,
        score: audit.score,
        title: audit.title,
        value: audit.displayValue ?? null,
        description: audit.description,
      });
    }
  }
  // Weighted failures first: they cost the category score the most.
  findings.sort((a, b) => b.weight - a.weight || a.score - b.score);
}

const result = {
  status,
  reason,
  training,
  training_note: training ? (report?.trainingNote ?? "") : "",
  url: report?.finalDisplayedUrl ?? collect.url ?? null,
  fetched_at: report?.fetchTime ?? null,
  lighthouse: report?.lighthouseVersion ?? null,
  categories,
  findings,
};
writeFileSync(join(dir, "findings.json"), `${JSON.stringify(result, null, 2)}\n`);

const lines = [
  `# Аудит ${training ? "(УЧЕБНЫЙ ОТЧЁТ)" : ""}`.trim(),
  "",
  `- Статус: **${status}**${reason ? ` — ${reason}` : ""}`,
  `- Адрес: ${result.url ?? "—"}`,
  `- Время отчёта: ${result.fetched_at ?? "—"}, Lighthouse ${result.lighthouse ?? "—"}`,
];
if (training) lines.push(`- ${result.training_note}`);
if (status === "ok") {
  lines.push("", "| Категория | Оценка |", "| --- | --- |");
  for (const [id, score] of Object.entries(categories)) lines.push(`| ${id} | ${score ?? "—"} |`);
  lines.push("", `Проваленных проверок: ${findings.length}`, "");
  for (const f of findings) {
    lines.push(
      `- \`${f.fingerprint}\` (${f.category}, вес ${f.weight}, оценка ${f.score}) ${f.title}${f.value ? ` — ${f.value}` : ""}`,
    );
  }
}
writeFileSync(join(dir, "summary.md"), `${lines.join("\n")}\n`);
console.log(lines.join("\n"));
