import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { buildProductionApp } from "../src/production.ts";

describe("production app: the built frontend and the API under /api in one process", () => {
  const staticDir = mkdtempSync(join(tmpdir(), "call-calendar-static-"));
  writeFileSync(join(staticDir, "index.html"), "<!doctype html><title>Календарь</title>");
  writeFileSync(join(staticDir, "app.js"), "console.log('app')");
  const app = buildProductionApp({ staticDir });
  afterAll(async () => {
    await app.close();
    rmSync(staticDir, { recursive: true, force: true });
  });

  it("answers the health check under /api", async () => {
    const res = await app.inject({ method: "GET", url: "/api/health" });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: "ok" });
  });

  it("serves the contract API under /api", async () => {
    const created = await app.inject({
      method: "POST",
      url: "/api/event-types",
      payload: { title: "Встреча 15 минут", durationMinutes: 15 },
    });
    expect(created.statusCode).toBe(201);
    const list = await app.inject({ method: "GET", url: "/api/event-types" });
    expect(list.json()).toEqual([created.json()]);
  });

  it("answers the contract's validation error under /api", async () => {
    const res = await app.inject({ method: "POST", url: "/api/event-types", payload: {} });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ code: "validation_error" });
  });

  it("serves the built frontend at / and its assets", async () => {
    const page = await app.inject({ method: "GET", url: "/" });
    expect(page.statusCode).toBe(200);
    expect(page.headers["content-type"]).toMatch(/text\/html/);
    expect(page.body).toContain("Календарь");
    const asset = await app.inject({ method: "GET", url: "/app.js" });
    expect(asset.statusCode).toBe(200);
    expect(asset.body).toBe("console.log('app')");
  });

  it.each(["/book", "/book/some-id", "/admin"])(
    "answers the SPA route %s with index.html",
    async (url) => {
      const res = await app.inject({ method: "GET", url });
      expect(res.statusCode).toBe(200);
      expect(res.headers["content-type"]).toMatch(/text\/html/);
      expect(res.body).toContain("Календарь");
    },
  );

  it("answers an unknown API path with a JSON 404, not the page", async () => {
    const res = await app.inject({ method: "GET", url: "/api/nope" });
    expect(res.statusCode).toBe(404);
    expect(res.headers["content-type"]).toMatch(/application\/json/);
  });

  it("does not serve the API without the prefix", async () => {
    const res = await app.inject({ method: "GET", url: "/event-types" });
    expect(res.headers["content-type"]).toMatch(/text\/html/);
  });
});
