import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app.ts";
import { createMemoryStore } from "../src/store.ts";

/** Monday 14 December 2026, 08:00 МСК. */
const mondayMorning = "2026-12-14T05:00:00.000Z";

/**
 * Books through the API while the clock says Monday morning, then returns an app on the same
 * store whose clock says `now`, so some of the bookings are already over or under way.
 */
async function bookThenLookAt(now: string, starts: string[]) {
  const store = createMemoryStore();
  const booker = buildApp({ now: () => Date.parse(mondayMorning), store });
  const create = await booker.inject({
    method: "POST",
    url: "/event-types",
    payload: { title: "Знакомство", durationMinutes: 30 },
  });
  const eventTypeId = create.json().id;
  for (const startsAt of starts) {
    const res = await booker.inject({
      method: "POST",
      url: "/bookings",
      payload: { eventTypeId, startsAt, guestName: "Анна", guestEmail: "anna@example.com" },
    });
    expect(res.statusCode).toBe(201);
  }
  return buildApp({ now: () => Date.parse(now), store });
}

function listBookings(app: Pick<ReturnType<typeof buildApp>, "inject">) {
  return app.inject({ method: "GET", url: "/bookings" });
}

describe("GET /bookings", () => {
  it("returns an empty list when nothing is booked", async () => {
    const app = buildApp({ now: () => Date.parse(mondayMorning) });

    const res = await listBookings(app);

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual([]);
  });

  it("returns whole bookings sorted by start", async () => {
    const app = await bookThenLookAt(mondayMorning, [
      "2026-12-16T07:00:00.000Z",
      "2026-12-15T07:00:00.000Z",
      "2026-12-15T06:00:00.000Z",
    ]);

    const res = await listBookings(app);

    expect(res.statusCode).toBe(200);
    const bookings = res.json();
    expect(bookings.map((b: { startsAt: string }) => b.startsAt)).toEqual([
      "2026-12-15T06:00:00.000Z",
      "2026-12-15T07:00:00.000Z",
      "2026-12-16T07:00:00.000Z",
    ]);
    expect(bookings[0]).toEqual({
      id: expect.any(String),
      eventTypeId: expect.any(String),
      startsAt: "2026-12-15T06:00:00.000Z",
      endsAt: "2026-12-15T06:30:00.000Z",
      guestName: "Анна",
      guestEmail: "anna@example.com",
      note: "",
      createdAt: mondayMorning,
    });
  });

  it("keeps a booking under way and drops the ones that have ended", async () => {
    // Tuesday 15 December, 10:15 МСК: 09:00–09:30 is over, 10:00–10:30 is under way.
    const app = await bookThenLookAt("2026-12-15T07:15:00.000Z", [
      "2026-12-15T06:00:00.000Z",
      "2026-12-15T07:00:00.000Z",
      "2026-12-15T08:00:00.000Z",
    ]);

    const res = await listBookings(app);

    expect(res.json().map((b: { startsAt: string }) => b.startsAt)).toEqual([
      "2026-12-15T07:00:00.000Z",
      "2026-12-15T08:00:00.000Z",
    ]);
  });

  it("drops a booking that ends exactly now", async () => {
    const app = await bookThenLookAt("2026-12-15T07:30:00.000Z", ["2026-12-15T07:00:00.000Z"]);

    const res = await listBookings(app);

    expect(res.json()).toEqual([]);
  });
});
