import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app.ts";
import { createMemoryStore } from "../src/store.ts";

const now = () => Date.parse("2026-12-14T05:00:00.000Z");

function eventType(title: string, createdAt: string) {
  return {
    id: crypto.randomUUID(),
    title,
    description: "",
    durationMinutes: 30,
    createdAt,
    archived: false,
  };
}

describe("GET /event-types", () => {
  it("returns an empty list when the store is empty", async () => {
    const app = buildApp({ now, store: createMemoryStore() });

    const res = await app.inject({ method: "GET", url: "/event-types" });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual([]);
  });

  it("returns event types ordered by createdAt, oldest first", async () => {
    const store = createMemoryStore();
    const second = eventType("Консультация", "2026-12-10T12:00:00.000Z");
    const third = {
      ...eventType("Разбор кода", "2026-12-11T08:30:00.000Z"),
      description: "Ревью PR",
    };
    const first = eventType("Знакомство", "2026-12-09T07:15:00.000Z");
    store.addEventType(second);
    store.addEventType(third);
    store.addEventType(first);
    const app = buildApp({ now, store });

    const res = await app.inject({ method: "GET", url: "/event-types" });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual([first, second, third]);
  });
});
