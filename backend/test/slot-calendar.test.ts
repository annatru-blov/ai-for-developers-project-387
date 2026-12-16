import { describe, expect, it } from "vitest";
import type { components } from "../src/api/schema.gen.ts";
import { buildApp } from "../src/app.ts";
import { createMemoryStore } from "../src/store.ts";

type SlotCalendar = components["schemas"]["SlotCalendar"];

/** Monday 14 December 2026, 08:00 МСК. */
const mondayMorning = "2026-12-14T05:00:00.000Z";

function eventType(durationMinutes: number) {
  return {
    id: crypto.randomUUID(),
    title: `Звонок на ${durationMinutes} мин`,
    description: "",
    durationMinutes,
    createdAt: "2026-12-01T09:00:00.000Z",
    archived: false,
  };
}

function booking(eventTypeId: string, startsAt: string, endsAt: string) {
  return {
    id: crypto.randomUUID(),
    eventTypeId,
    startsAt,
    endsAt,
    guestName: "Мария",
    guestEmail: "maria@example.com",
    note: "",
    createdAt: "2026-12-01T10:00:00.000Z",
    archived: false,
  };
}

/** Builds the app with a frozen clock and returns the slot calendar of a new event type. */
async function slotCalendar({
  now = mondayMorning,
  durationMinutes = 30,
  setup,
}: {
  now?: string;
  durationMinutes?: number;
  setup?: (store: ReturnType<typeof createMemoryStore>, eventTypeId: string) => void;
} = {}): Promise<SlotCalendar> {
  const store = createMemoryStore();
  const type = eventType(durationMinutes);
  store.addEventType(type);
  setup?.(store, type.id);
  const app = buildApp({ now: () => Date.parse(now), store });

  const res = await app.inject({ method: "GET", url: `/event-types/${type.id}/slots` });

  expect(res.statusCode).toBe(200);
  return res.json();
}

function day(calendar: SlotCalendar, date: string) {
  const found = calendar.days.find((d) => d.date === date);
  if (found === undefined) throw new Error(`No day ${date} in the calendar`);
  return found;
}

const starts = (calendar: SlotCalendar, date: string) =>
  day(calendar, date).slots.map((slot) => slot.startsAt);

describe("GET /event-types/{id}/slots", () => {
  it.each([
    ["an unknown UUID", "0f9a3b2c-1d4e-4f5a-8b6c-7d8e9f0a1b2c"],
    ["a string that is not a UUID", "not-a-uuid"],
  ])("answers 404 event_type_not_found for %s", async (_, id) => {
    const app = buildApp({ now: () => Date.parse(mondayMorning), store: createMemoryStore() });

    const res = await app.inject({ method: "GET", url: `/event-types/${id}/slots` });

    expect(res.statusCode).toBe(404);
    expect(res.json()).toEqual({ code: "event_type_not_found", message: expect.any(String) });
  });

  it("covers today and the next 13 dates in Moscow time", async () => {
    const calendar = await slotCalendar();

    expect(calendar.timeZone).toBe("Europe/Moscow");
    expect(calendar.days.map((d) => d.date)).toEqual([
      "2026-12-14",
      "2026-12-15",
      "2026-12-16",
      "2026-12-17",
      "2026-12-18",
      "2026-12-19",
      "2026-12-20",
      "2026-12-21",
      "2026-12-22",
      "2026-12-23",
      "2026-12-24",
      "2026-12-25",
      "2026-12-26",
      "2026-12-27",
    ]);
  });

  it("moves the window at midnight Moscow time, not UTC", async () => {
    const beforeMidnight = await slotCalendar({ now: "2026-12-14T20:59:59.999Z" });
    const atMidnight = await slotCalendar({ now: "2026-12-14T21:00:00.000Z" });

    expect(beforeMidnight.days[0].date).toBe("2026-12-14");
    expect(beforeMidnight.days[13].date).toBe("2026-12-27");
    expect(atMidnight.days).toHaveLength(14);
    expect(atMidnight.days[0].date).toBe("2026-12-15");
    expect(atMidnight.days[13].date).toBe("2026-12-28");
  });

  it("starts slots every 15 minutes from 09:00 and ends the last one by 18:00 Moscow time", async () => {
    const calendar = await slotCalendar({ durationMinutes: 30 });

    const slots = day(calendar, "2026-12-15").slots;
    expect(slots).toHaveLength(35);
    expect(slots[0]).toEqual({
      startsAt: "2026-12-15T06:00:00.000Z",
      endsAt: "2026-12-15T06:30:00.000Z",
      status: "free",
    });
    expect(slots[1].startsAt).toBe("2026-12-15T06:15:00.000Z");
    expect(slots.at(-1)).toEqual({
      startsAt: "2026-12-15T14:30:00.000Z",
      endsAt: "2026-12-15T15:00:00.000Z",
      status: "free",
    });
  });

  it("keeps the 15-minute grid for a duration that is not a multiple of 15, so slots overlap", async () => {
    const calendar = await slotCalendar({ durationMinutes: 40 });

    const slots = day(calendar, "2026-12-15").slots;
    expect(slots.slice(0, 2)).toEqual([
      { startsAt: "2026-12-15T06:00:00.000Z", endsAt: "2026-12-15T06:40:00.000Z", status: "free" },
      { startsAt: "2026-12-15T06:15:00.000Z", endsAt: "2026-12-15T06:55:00.000Z", status: "free" },
    ]);
    // 17:15–17:55 still fits; 17:30–18:10 would not.
    expect(slots.at(-1)?.startsAt).toBe("2026-12-15T14:15:00.000Z");
    expect(slots).toHaveLength(34);
  });

  it("offers a 9-hour meeting a single slot that fills the working hours", async () => {
    const calendar = await slotCalendar({ durationMinutes: 540 });

    expect(day(calendar, "2026-12-15").slots).toEqual([
      { startsAt: "2026-12-15T06:00:00.000Z", endsAt: "2026-12-15T15:00:00.000Z", status: "free" },
    ]);
  });

  it("does not offer a slot whose start is now or earlier", async () => {
    // 10:00 МСК exactly: the 10:00 slot has started, 10:15 is the first one offered.
    const calendar = await slotCalendar({ now: "2026-12-14T07:00:00.000Z" });

    expect(starts(calendar, "2026-12-14")[0]).toBe("2026-12-14T07:15:00.000Z");
    expect(starts(calendar, "2026-12-15")[0]).toBe("2026-12-15T06:00:00.000Z");
  });

  it("keeps today in the window as an empty day after 18:00 Moscow time", async () => {
    // 18:30 МСК.
    const calendar = await slotCalendar({ now: "2026-12-14T15:30:00.000Z" });

    expect(calendar.days).toHaveLength(14);
    expect(calendar.days[0]).toEqual({ date: "2026-12-14", slots: [] });
    expect(calendar.days[1].slots).not.toHaveLength(0);
  });

  it("marks a slot busy when it overlaps a booking of any event type, and free when it only touches one", async () => {
    const calendar = await slotCalendar({
      durationMinutes: 30,
      setup: (store) => {
        const other = eventType(15);
        store.addEventType(other);
        // 10:00–10:15 МСК on Tuesday.
        store.addBookingIfFree(
          booking(other.id, "2026-12-15T07:00:00.000Z", "2026-12-15T07:15:00.000Z"),
        );
      },
    });

    const status = (startsAt: string) =>
      day(calendar, "2026-12-15").slots.find((slot) => slot.startsAt === startsAt)?.status;
    expect(status("2026-12-15T06:30:00.000Z")).toBe("free"); // 09:30–10:00 touches it
    expect(status("2026-12-15T06:45:00.000Z")).toBe("busy"); // 09:45–10:15
    expect(status("2026-12-15T07:00:00.000Z")).toBe("busy"); // 10:00–10:30
    expect(status("2026-12-15T07:15:00.000Z")).toBe("free"); // 10:15–10:45 touches it
    expect(day(calendar, "2026-12-16").slots.every((slot) => slot.status === "free")).toBe(true);
  });
});
