import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app.ts";
import { createMemoryStore } from "../src/store.ts";

const now = () => Date.parse("2026-12-14T05:00:00.000Z");
const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function post(body: unknown, app = buildApp({ now, store: createMemoryStore() })) {
  return app.inject({ method: "POST", url: "/event-types", payload: body as object });
}

describe("POST /event-types", () => {
  it("creates an event type and lists it", async () => {
    const app = buildApp({ now, store: createMemoryStore() });

    const res = await post(
      { title: "Знакомство", description: "Короткий звонок", durationMinutes: 30 },
      app,
    );

    expect(res.statusCode).toBe(201);
    const created = res.json();
    expect(created).toEqual({
      id: expect.stringMatching(uuidV4),
      title: "Знакомство",
      description: "Короткий звонок",
      durationMinutes: 30,
      createdAt: "2026-12-14T05:00:00.000Z",
      archived: false,
    });
    const list = await app.inject({ method: "GET", url: "/event-types" });
    expect(list.json()).toEqual([created]);
  });

  it("trims strings, drops unknown fields and defaults the description to an empty string", async () => {
    const res = await post({
      title: "  Разбор кода \n",
      durationMinutes: 90,
      id: "11111111-1111-4111-8111-111111111111",
      createdAt: "2020-01-01T00:00:00.000Z",
      color: "red",
    });

    expect(res.statusCode).toBe(201);
    expect(res.json()).toEqual({
      id: expect.stringMatching(uuidV4),
      title: "Разбор кода",
      description: "",
      durationMinutes: 90,
      createdAt: "2026-12-14T05:00:00.000Z",
      archived: false,
    });
  });

  it("trims the description", async () => {
    const res = await post({ title: "Звонок", description: "  Ревью PR  ", durationMinutes: 15 });

    expect(res.json().description).toBe("Ревью PR");
  });

  it("allows event types with the same title", async () => {
    const app = buildApp({ now, store: createMemoryStore() });
    const body = { title: "Знакомство", durationMinutes: 30 };

    const first = await post(body, app);
    const second = await post(body, app);

    expect(second.statusCode).toBe(201);
    expect(second.json().id).not.toBe(first.json().id);
    const list = await app.inject({ method: "GET", url: "/event-types" });
    expect(list.json()).toHaveLength(2);
  });

  it.each([
    { title: "x".repeat(100), durationMinutes: 1 },
    { title: "x", description: "y".repeat(500), durationMinutes: 540 },
    { title: "x", description: "", durationMinutes: 45 },
  ])("accepts boundary values %#", async (body) => {
    expect((await post(body)).statusCode).toBe(201);
  });

  it.each([
    ["missing title", { durationMinutes: 30 }, "title", "is required"],
    ["empty title", { title: "", durationMinutes: 30 }, "title", "must not be empty"],
    ["title of only spaces", { title: "   ", durationMinutes: 30 }, "title", "must not be empty"],
    [
      "title over 100",
      { title: "x".repeat(101), durationMinutes: 30 },
      "title",
      "must be at most 100 characters",
    ],
    ["title not a string", { title: 42, durationMinutes: 30 }, "title", "must be string"],
    [
      "description over 500",
      { title: "x", description: "y".repeat(501), durationMinutes: 30 },
      "description",
      "must be at most 500 characters",
    ],
    ["missing duration", { title: "x" }, "durationMinutes", "is required"],
    ["duration 0", { title: "x", durationMinutes: 0 }, "durationMinutes", "must be at least 1"],
    [
      "duration 541",
      { title: "x", durationMinutes: 541 },
      "durationMinutes",
      "must be at most 540",
    ],
    [
      "fractional duration",
      { title: "x", durationMinutes: 1.5 },
      "durationMinutes",
      "must be integer",
    ],
    [
      "duration as a string",
      { title: "x", durationMinutes: "30" },
      "durationMinutes",
      "must be integer",
    ],
  ])("rejects %s with 400 validation_error", async (_name, body, field, message) => {
    const app = buildApp({ now, store: createMemoryStore() });

    const res = await post(body, app);

    expect(res.statusCode).toBe(400);
    expect(res.json()).toEqual({
      code: "validation_error",
      message: "The request body is invalid",
      fields: [{ field, message }],
    });
    const list = await app.inject({ method: "GET", url: "/event-types" });
    expect(list.json()).toEqual([]);
  });

  it("reports every invalid field at once", async () => {
    const res = await post({ title: "", durationMinutes: 0 });

    expect(res.statusCode).toBe(400);
    expect(
      res
        .json()
        .fields.map((f: { field: string }) => f.field)
        .sort(),
    ).toEqual(["durationMinutes", "title"]);
  });

  it("answers broken JSON with validation_error and empty fields", async () => {
    const app = buildApp({ now, store: createMemoryStore() });

    const res = await app.inject({
      method: "POST",
      url: "/event-types",
      headers: { "content-type": "application/json" },
      payload: '{"title": "x",',
    });

    expect(res.statusCode).toBe(400);
    expect(res.json()).toEqual({
      code: "validation_error",
      message: "The request body is invalid",
      fields: [],
    });
  });

  it("answers a wrong Content-Type with validation_error and empty fields", async () => {
    const app = buildApp({ now, store: createMemoryStore() });

    const res = await app.inject({
      method: "POST",
      url: "/event-types",
      headers: { "content-type": "text/plain" },
      payload: "title=x",
    });

    expect(res.statusCode).toBe(400);
    expect(res.json()).toEqual({
      code: "validation_error",
      message: "The request body is invalid",
      fields: [],
    });
  });

  it("answers a body that is not an object with empty fields", async () => {
    const res = await post([1, 2]);

    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ code: "validation_error", fields: [] });
  });
});
