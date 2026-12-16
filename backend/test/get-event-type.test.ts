import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app.ts";
import { createMemoryStore } from "../src/store.ts";

const now = () => Date.parse("2026-12-14T05:00:00.000Z");

const eventType = {
  id: "5b1c4f0e-2f6a-4d4b-9c1e-0a3f6d2b7e11",
  title: "Знакомство",
  description: "Короткий звонок",
  durationMinutes: 30,
  createdAt: "2026-12-10T12:00:00.000Z",
  archived: false,
};

describe("GET /event-types/{id}", () => {
  it("returns the event type", async () => {
    const store = createMemoryStore();
    store.addEventType(eventType);
    const app = buildApp({ now, store });

    const res = await app.inject({ method: "GET", url: `/event-types/${eventType.id}` });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual(eventType);
  });

  it.each([
    ["an unknown UUID", "0f9a3b2c-1d4e-4f5a-8b6c-7d8e9f0a1b2c"],
    ["a string that is not a UUID", "not-a-uuid"],
  ])("answers 404 event_type_not_found for %s", async (_, id) => {
    const store = createMemoryStore();
    store.addEventType(eventType);
    const app = buildApp({ now, store });

    const res = await app.inject({ method: "GET", url: `/event-types/${id}` });

    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ code: "event_type_not_found", message: expect.any(String) });
  });
});
