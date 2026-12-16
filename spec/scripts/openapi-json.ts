// Converts openapi.yaml to JSON for the backend: Fastify validates request bodies by its schemas.
import { readFileSync, writeFileSync } from "node:fs";
import { parse } from "yaml";

const [input, output] = process.argv.slice(2);
if (!input || !output) throw new Error("Usage: openapi-json <openapi.yaml> <output.json>");

writeFileSync(output, `${JSON.stringify(parse(readFileSync(input, "utf8")), null, 2)}\n`);
