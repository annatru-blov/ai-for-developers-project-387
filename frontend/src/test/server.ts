import { setupServer } from "msw/node";

/**
 * Network for component tests: MSW intercepts `fetch`, so the generated SDK runs for real.
 * Tests add handlers with `server.use(http.get("/api/...", ...))`.
 */
export const server = setupServer();
