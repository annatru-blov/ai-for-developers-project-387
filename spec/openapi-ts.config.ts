import { defineConfig } from "@hey-api/openapi-ts";

export default defineConfig({
  input: "./openapi.yaml",
  output: "../frontend/src/api",
  plugins: [
    "@hey-api/typescript",
    "@hey-api/sdk",
    // The /api prefix is not part of the contract: frontend/src/api-config.ts adds it.
    { name: "@hey-api/client-fetch", runtimeConfigPath: "../frontend/src/api-config.ts" },
  ],
});
