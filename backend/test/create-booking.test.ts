import { describe, expect, it } from "vitest";
import { buildApp } from "../src/app.ts";
import { createMemoryStore } from "../src/store.ts";

/** Monday 14 December 2026, 08:00 МСК. */
const mondayMorning = "2026-12-14T05:00:00.000Z";
const uuidV4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** Builds the app with a frozen clock and one event type of the given duration. */
function setup({ now = mondayMorning, durationMinutes = 30 } = {}) {
  const store = createMemoryStore();
  const app = buildApp({ now: () => Date.parse(now), store });
  const eventType = {
    id: crypto.randomUUID(),
    title: `Звонок на ${durationMinutes} мин`,
    description: "",
    durationMinutes,
    createdAt: "2026-12-01T09:00:00.000Z",
    archived: false,
  };
  store.addEventType(eventType);

  function addEventType(duration: number) {
    const other = { ...eventType, id: crypto.randomUUID(), durationMinutes: duration };
    store.addEventType(other);
    return other.id;
  }

  function book(body: Record<string, unknown>) {
    return app.inject({
      method: "POST",
      url: "/bookings",
      payload: {
        eventTypeId: eventType.id,
        guestName: "Анна",
        guestEmail: "anna@example.com",
        ...body,
      },
    });
  }

  return { app, eventTypeId: eventType.id, addEventType, book };
}

describe("POST /bookings", () => {
  it("creates a booking that ends after the event type's duration", async () => {
    const { eventTypeId, book } = setup({ durationMinutes: 30 });

    const res = await book({ startsAt: "2026-12-15T07:00:00.000Z", note: "Обсудить ревью" });

    expect(res.statusCode).toBe(201);
    expect(res.json()).toEqual({
      id: expect.stringMatching(uuidV4),
      eventTypeId,
      startsAt: "2026-12-15T07:00:00.000Z",
      endsAt: "2026-12-15T07:30:00.000Z",
      guestName: "Анна",
      guestEmail: "anna@example.com",
      note: "Обсудить ревью",
      createdAt: mondayMorning,
    });
  });

  it("trims strings, keeps the email's case, drops unknown fields and defaults the note to an empty string", async () => {
    const { book } = setup();

    const res = await book({
      startsAt: "2026-12-15T07:00:00.000Z",
      guestName: "  Анна Петрова ",
      guestEmail: " Anna@Example.com ",
      note: "   ",
      id: "11111111-1111-4111-8111-111111111111",
      endsAt: "2026-12-15T09:00:00.000Z",
      createdAt: "2020-01-01T00:00:00.000Z",
      phone: "+7 900 000-00-00",
    });

    expect(res.statusCode).toBe(201);
    const booking = res.json();
    expect(booking.id).not.toBe("11111111-1111-4111-8111-111111111111");
    expect(booking).toMatchObject({
      guestName: "Анна Петрова",
      guestEmail: "Anna@Example.com",
      note: "",
      endsAt: "2026-12-15T07:30:00.000Z",
      createdAt: mondayMorning,
    });
    expect(Object.keys(booking).sort()).toEqual([
      "createdAt",
      "endsAt",
      "eventTypeId",
      "guestEmail",
      "guestName",
      "id",
      "note",
      "startsAt",
    ]);
  });

  it.each([
    ["no guest name", { guestName: undefined }, "guestName", "is required"],
    ["a blank guest name", { guestName: "   " }, "guestName", "must not be empty"],
    [
      "a guest name over 100 characters",
      { guestName: "а".repeat(101) },
      "guestName",
      "must be at most 100 characters",
    ],
    ["no email", { guestEmail: undefined }, "guestEmail", "is required"],
    [
      "an email without @",
      { guestEmail: "anna.example.com" },
      "guestEmail",
      "must be a valid email",
    ],
    [
      "an email over 254 characters",
      { guestEmail: `${"a".repeat(243)}@example.com` },
      "guestEmail",
      "must be at most 254 characters",
    ],
    [
      "a note over 500 characters",
      { note: "з".repeat(501) },
      "note",
      "must be at most 500 characters",
    ],
    [
      "an eventTypeId that is not a UUID",
      { eventTypeId: "not-a-uuid" },
      "eventTypeId",
      "must be a valid uuid",
    ],
    ["no startsAt", { startsAt: undefined }, "startsAt", "is required"],
    [
      "a startsAt that is not a date-time",
      { startsAt: "завтра в 10" },
      "startsAt",
      "must be a valid date-time",
    ],
  ])("answers 400 validation_error for %s", async (_, body, field, message) => {
    const { book } = setup();

    const res = await book({ startsAt: "2026-12-15T07:00:00.000Z", ...body });

    expect(res.statusCode).toBe(400);
    expect(res.json()).toEqual({
      code: "validation_error",
      message: "The request body is invalid",
      fields: [{ field, message }],
    });
  });

  it("answers 400 validation_error with empty fields for broken JSON", async () => {
    const { app } = setup();

    const res = await app.inject({
      method: "POST",
      url: "/bookings",
      headers: { "content-type": "application/json" },
      payload: "{",
    });

    expect(res.statusCode).toBe(400);
    expect(res.json()).toEqual({
      code: "validation_error",
      message: "The request body is invalid",
      fields: [],
    });
  });

  it("answers 404 event_type_not_found for an unknown event type", async () => {
    const { book } = setup();

    const res = await book({
      eventTypeId: "0f9a3b2c-1d4e-4f5a-8b6c-7d8e9f0a1b2c",
      startsAt: "2026-12-15T07:00:00.000Z",
    });

    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ code: "event_type_not_found", message: expect.any(String) });
  });

  it("checks the event type before the slot", async () => {
    const { book } = setup();

    const res = await book({
      eventTypeId: "0f9a3b2c-1d4e-4f5a-8b6c-7d8e9f0a1b2c",
      startsAt: "2026-12-15T07:07:00.000Z",
    });

    expect(res.statusCode).toBe(404);
  });

  // 09:00 МСК = 06:00Z, 18:00 МСК = 15:00Z; the window is 14–27 December in Moscow time.
  it.each([
    ["a start off the 15-minute grid", "2026-12-15T07:10:00.000Z"],
    ["a start before 09:00 МСК", "2026-12-15T05:45:00.000Z"],
    ["a slot that ends after 18:00 МСК", "2026-12-15T14:45:00.000Z"],
    ["a start at 18:00 МСК", "2026-12-15T15:00:00.000Z"],
    ["a start with seconds", "2026-12-15T07:00:30.000Z"],
    ["a start with milliseconds", "2026-12-15T07:00:00.001Z"],
    ["a date after the booking window", "2026-12-28T07:00:00.000Z"],
    ["a date before the booking window", "2026-12-13T07:00:00.000Z"],
  ])("answers 400 slot_not_offered for %s", async (_, startsAt) => {
    const { book } = setup({ durationMinutes: 30 });

    const res = await book({ startsAt });

    expect(res.statusCode).toBe(400);
    expect(res.json()).toEqual({ code: "slot_not_offered", message: expect.any(String) });
  });

  it.each([
    ["the first slot of the day", "2026-12-15T06:00:00.000Z"],
    ["the last slot that ends at 18:00 МСК", "2026-12-15T14:30:00.000Z"],
    ["the last date of the window", "2026-12-27T07:00:00.000Z"],
  ])("accepts %s", async (_, startsAt) => {
    const { book } = setup({ durationMinutes: 30 });

    const res = await book({ startsAt });

    expect(res.statusCode).toBe(201);
  });

  it.each([
    ["a slot that has started", "2026-12-14T07:05:00.000Z"],
    ["a slot that starts right now", "2026-12-14T07:00:00.000Z"],
  ])("answers 409 slot_passed for %s", async (_, now) => {
    const { book } = setup({ now });

    const res = await book({ startsAt: "2026-12-14T07:00:00.000Z" });

    expect(res.statusCode).toBe(409);
    expect(res.json()).toEqual({ code: "slot_passed", message: expect.any(String) });
  });

  it("accepts a slot that starts a millisecond from now", async () => {
    const { book } = setup({ now: "2026-12-14T06:59:59.999Z" });

    const res = await book({ startsAt: "2026-12-14T07:00:00.000Z" });

    expect(res.statusCode).toBe(201);
  });

  it("answers 409 slot_taken for the same slot booked twice", async () => {
    const { book } = setup();
    expect((await book({ startsAt: "2026-12-15T07:00:00.000Z" })).statusCode).toBe(201);

    const res = await book({ startsAt: "2026-12-15T07:00:00.000Z", guestName: "Борис" });

    expect(res.statusCode).toBe(409);
    expect(res.json()).toEqual({ code: "slot_taken", message: expect.any(String) });
  });

  it("answers 409 slot_taken for a partial overlap with a booking of another event type", async () => {
    const { book, addEventType } = setup({ durationMinutes: 30 });
    const shortCall = addEventType(15);
    // 10:15–10:30 МСК of the 15-minute type.
    const first = await book({ eventTypeId: shortCall, startsAt: "2026-12-15T07:15:00.000Z" });
    expect(first.statusCode).toBe(201);

    // 10:00–10:30 МСК overlaps it by 15 minutes.
    const res = await book({ startsAt: "2026-12-15T07:00:00.000Z" });

    expect(res.statusCode).toBe(409);
    expect(res.json()).toEqual({ code: "slot_taken", message: expect.any(String) });
  });

  // 60-minute type at 10:00–11:00 МСК, 30-minute type at 10:30–11:00 МСК.
  it.each([
    ["the 60-minute type first, then the 30-minute type", "hour", "halfHour"],
    ["the 30-minute type first, then the 60-minute type", "halfHour", "hour"],
  ] as const)(
    "answers 409 slot_taken for a 60/30-minute partial overlap: %s",
    async (_, firstType, secondType) => {
      const { book, eventTypeId, addEventType } = setup({ durationMinutes: 60 });
      const calls = {
        hour: { eventTypeId, startsAt: "2026-12-15T07:00:00.000Z" },
        halfHour: { eventTypeId: addEventType(30), startsAt: "2026-12-15T07:30:00.000Z" },
      };
      const first = await book(calls[firstType]);
      expect(first.statusCode).toBe(201);

      const res = await book({ ...calls[secondType], guestName: "Борис" });

      expect(res.statusCode).toBe(409);
      expect(res.json()).toEqual({ code: "slot_taken", message: expect.any(String) });
    },
  );

  it("accepts bookings that only touch an existing one", async () => {
    const { book } = setup({ durationMinutes: 30 });
    expect((await book({ startsAt: "2026-12-15T07:00:00.000Z" })).statusCode).toBe(201);

    const before = await book({ startsAt: "2026-12-15T06:30:00.000Z" });
    const after = await book({ startsAt: "2026-12-15T07:30:00.000Z" });

    expect(before.statusCode).toBe(201);
    expect(after.statusCode).toBe(201);
  });

  it("lets only one of two concurrent requests for overlapping times through", async () => {
    const { book, addEventType } = setup({ durationMinutes: 30 });
    const hourCall = addEventType(60);

    const responses = await Promise.all([
      book({ startsAt: "2026-12-15T07:15:00.000Z", guestName: "Анна" }),
      book({ eventTypeId: hourCall, startsAt: "2026-12-15T07:00:00.000Z", guestName: "Борис" }),
    ]);

    expect(responses.map((res) => res.statusCode).sort()).toEqual([201, 409]);
    const conflict = responses.find((res) => res.statusCode === 409);
    expect(conflict?.json()).toEqual({ code: "slot_taken", message: expect.any(String) });
  });

  it("makes overlapping slots busy in the slot calendar", async () => {
    const { app, eventTypeId, book } = setup({ durationMinutes: 30 });
    expect((await book({ startsAt: "2026-12-15T07:00:00.000Z" })).statusCode).toBe(201);

    const res = await app.inject({ method: "GET", url: `/event-types/${eventTypeId}/slots` });

    const tuesday = res.json().days.find((d: { date: string }) => d.date === "2026-12-15");
    const around = tuesday.slots
      .filter((slot: { startsAt: string }) =>
        ["06:30", "06:45", "07:00", "07:15", "07:30"].includes(slot.startsAt.slice(11, 16)),
      )
      .map((slot: { startsAt: string; status: string }) => [
        slot.startsAt.slice(11, 16),
        slot.status,
      ]);
    expect(around).toEqual([
      ["06:30", "free"],
      ["06:45", "busy"],
      ["07:00", "busy"],
      ["07:15", "busy"],
      ["07:30", "free"],
    ]);
  });
});
