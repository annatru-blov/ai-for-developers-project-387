import { resolve } from "node:path";
import { buildApp } from "./app.ts";
import { buildProductionApp } from "./production.ts";

const port = Number(process.env.PORT || 3000);
// A fixed "now" (ISO instant) for the browser scenario; real time when unset.
const fixedNow = process.env.APP_NOW;
const now = fixedNow === undefined ? Date.now : () => Date.parse(fixedNow);
if (Number.isNaN(now())) throw new Error(`APP_NOW is not a valid instant: ${fixedNow}`);
// The built frontend: when set (the Docker image), one process serves it and the API under `/api`.
const staticDir = process.env.STATIC_DIR;
const app =
  staticDir === undefined
    ? buildApp({ logger: true, now })
    : buildProductionApp({ logger: true, now, staticDir: resolve(staticDir) });

try {
  await app.listen({ port, host: "0.0.0.0" });
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
