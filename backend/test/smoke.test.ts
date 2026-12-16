import { afterAll, describe, expect, it } from "vitest";
import { buildApp } from "../src/app.ts";

describe("smoke", () => {
  const app = buildApp();
  afterAll(() => app.close());

  it("starts and responds to /health", async () => {
    const res = await app.inject({ method: "GET", url: "/health" });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: "ok" });
  });
});
