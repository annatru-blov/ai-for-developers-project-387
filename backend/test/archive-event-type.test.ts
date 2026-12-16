import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app.ts";

/** Monday 14 December 2026, 08:00 МСК. */
const mondayMorning = "2026-12-14T05:00:00.000Z";
const tuesday10 = "2026-12-15T07:00:00.000Z";
const unknownId = "0f9a3b2c-1d4e-4f5a-8b6c-7d8e9f0a1b2c";

async function setup() {
  const app = buildApp({ now: () => Date.parse(mondayMorning) });
  const create = (title: string) =>
    app.inject({ method: "POST", url: "/event-types", payload: { title, durationMinutes: 30 } });
  const { id } = (await create("Акция")).json();
  const { id: otherId } = (await create("Обычный звонок")).json();
  const post = (url: string) => app.inject({ method: "POST", url });
  const book = (eventTypeId: string, startsAt = tuesday10) =>
    app.inject({
      method: "POST",
      url: "/bookings",
      payload: { eventTypeId, startsAt, guestName: "Анна", guestEmail: "anna@example.com" },
    });
  const catalog = async (query = "") =>
    (await app.inject({ method: "GET", url: `/event-types${query}` })).json();
  return { app, id, otherId, post, book, catalog };
}

describe("archiving an event type", () => {
  it("creates event types that are not archived", async () => {
    const { id, app } = await setup();

    const res = await app.inject({ method: "GET", url: `/event-types/${id}` });

    expect(res.json().archived).toBe(false);
  });

  it("hides an archived type from the guest catalog but keeps it for the admin list", async () => {
    const { id, otherId, post, catalog } = await setup();

    const res = await post(`/event-types/${id}/archive`);

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ id, archived: true });
    expect((await catalog()).map((t: { id: string }) => t.id)).toEqual([otherId]);
    const all = await catalog("?includeArchived=true");
    expect(all.map((t: { id: string; archived: boolean }) => [t.id, t.archived])).toEqual([
      [id, true],
      [otherId, false],
    ]);
  });

  it.each(["1", "yes", "True", ""])(
    "rejects includeArchived=%j with validation_error",
    async (value) => {
      const { app } = await setup();

      const res = await app.inject({ method: "GET", url: `/event-types?includeArchived=${value}` });

      expect(res.statusCode).toBe(400);
      expect(res.json()).toMatchObject({
        code: "validation_error",
        fields: [{ field: "includeArchived" }],
      });
    },
  );

  it("accepts includeArchived=false as the guest catalog", async () => {
    const { id, otherId, post, catalog } = await setup();
    await post(`/event-types/${id}/archive`);

    const list = await catalog("?includeArchived=false");

    expect(list.map((t: { id: string }) => t.id)).toEqual([otherId]);
  });

  it("still returns an archived type by id, with the flag", async () => {
    const { app, id, post } = await setup();
    await post(`/event-types/${id}/archive`);

    const res = await app.inject({ method: "GET", url: `/event-types/${id}` });

    expect(res.statusCode).toBe(200);
    expect(res.json().archived).toBe(true);
  });

  it("is idempotent, and answers 404 event_type_not_found for an unknown id", async () => {
    const { id, post } = await setup();
    await post(`/event-types/${id}/archive`);

    expect((await post(`/event-types/${id}/archive`)).statusCode).toBe(200);
    for (const action of ["archive", "unarchive"]) {
      const res = await post(`/event-types/${unknownId}/${action}`);
      expect(res.statusCode).toBe(404);
      expect(res.json().code).toBe("event_type_not_found");
    }
  });

  it("rejects a new booking of an archived type with event_type_archived", async () => {
    const { app, id, post, book } = await setup();
    await post(`/event-types/${id}/archive`);

    const res = await book(id);

    expect(res.statusCode).toBe(409);
    expect(res.json().code).toBe("event_type_archived");
    expect((await app.inject({ method: "GET", url: "/bookings" })).json()).toEqual([]);
  });

  it("offers no slots for an archived type", async () => {
    const { app, id, post } = await setup();
    await post(`/event-types/${id}/archive`);

    const res = await app.inject({ method: "GET", url: `/event-types/${id}/slots` });

    expect(res.statusCode).toBe(409);
    expect(res.json().code).toBe("event_type_archived");
  });

  it("keeps earlier bookings and their busy slots for every type", async () => {
    const { app, id, otherId, post, book } = await setup();
    expect((await book(id)).statusCode).toBe(201);

    await post(`/event-types/${id}/archive`);

    const bookings = (await app.inject({ method: "GET", url: "/bookings" })).json();
    expect(bookings.map((b: { eventTypeId: string }) => b.eventTypeId)).toEqual([id]);
    const conflict = await book(otherId);
    expect(conflict.statusCode).toBe(409);
    expect(conflict.json().code).toBe("slot_taken");
    const calendar = (
      await app.inject({ method: "GET", url: `/event-types/${otherId}/slots` })
    ).json();
    const slot = calendar.days
      .flatMap((day: { slots: { startsAt: string; status: string }[] }) => day.slots)
      .find((s: { startsAt: string }) => s.startsAt === tuesday10);
    expect(slot.status).toBe("busy");
  });
});

describe("returning an event type from the archive", () => {
  it("puts it back into the catalog and accepts bookings, keeping the old ones", async () => {
    const { app, id, post, book, catalog } = await setup();
    await book(id);
    await post(`/event-types/${id}/archive`);

    const res = await post(`/event-types/${id}/unarchive`);

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ id, archived: false });
    expect((await catalog()).map((t: { id: string }) => t.id)).toContain(id);
    expect((await book(id, "2026-12-15T09:00:00.000Z")).statusCode).toBe(201);
    expect((await app.inject({ method: "GET", url: "/bookings" })).json()).toHaveLength(2);
  });

  it("is idempotent for a type that is not archived", async () => {
    const { id, post } = await setup();

    const res = await post(`/event-types/${id}/unarchive`);

    expect(res.statusCode).toBe(200);
    expect(res.json().archived).toBe(false);
  });
});
