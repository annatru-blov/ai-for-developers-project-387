import type { components } from "./api/schema.gen.ts";

type SlotCalendar = components["schemas"]["SlotCalendar"];
type SlotDay = components["schemas"]["SlotDay"];

/** A half-open interval `[startsAt, endsAt)` in milliseconds since the epoch. */
export type Interval = { startsAt: number; endsAt: number };

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/** Owner time is Europe/Moscow: UTC+3 all year, no daylight saving time. */
export const OWNER_TIME_ZONE = "Europe/Moscow";
const OWNER_OFFSET = 3 * 60 * MINUTE;

const WINDOW_DAYS = 14;
const WORKDAY_START = 9 * 60 * MINUTE;
const WORKDAY_END = 18 * 60 * MINUTE;
const START_STEP = 15 * MINUTE;

/** Midnight in owner time of the owner-time date that contains `at`, as a UTC instant. */
function ownerMidnight(at: number): number {
  return Math.floor((at + OWNER_OFFSET) / DAY) * DAY - OWNER_OFFSET;
}

/** `YYYY-MM-DD` of the owner-time date that starts at the given owner midnight. */
function ownerDate(midnight: number): string {
  return new Date(midnight + OWNER_OFFSET).toISOString().slice(0, 10);
}

/**
 * Grid of slot intervals of one owner-time day: starts every 15 minutes from 09:00, each slot
 * ends by 18:00. Past and busy slots are not filtered out here.
 */
function daySlots(midnight: number, durationMinutes: number): Interval[] {
  const duration = durationMinutes * MINUTE;
  const slots: Interval[] = [];
  for (let offset = WORKDAY_START; offset + duration <= WORKDAY_END; offset += START_STEP) {
    slots.push({ startsAt: midnight + offset, endsAt: midnight + offset + duration });
  }
  return slots;
}

/** Owner midnights of the booking window: today and the next 13 dates in owner time. */
function windowMidnights(now: number): number[] {
  const today = ownerMidnight(now);
  return Array.from({ length: WINDOW_DAYS }, (_, i) => today + i * DAY);
}

/** Overlap of half-open intervals; adjacency (one ends when the other starts) is not one. */
export function overlaps(a: Interval, b: Interval): boolean {
  return a.startsAt < b.endsAt && b.startsAt < a.endsAt;
}

/**
 * Whether `startsAt` is a start the calendar can offer for this duration: on the 15-minute grid
 * from 09:00, the slot ends by 18:00, the date is in the booking window and the time has no
 * seconds or milliseconds. Ignores whether the slot is past or busy (`slot_passed`/`slot_taken`).
 */
export function isOfferedStart(startsAt: number, durationMinutes: number, now: number): boolean {
  const midnight = ownerMidnight(startsAt);
  if (!windowMidnights(now).includes(midnight)) return false;
  return daySlots(midnight, durationMinutes).some((slot) => slot.startsAt === startsAt);
}

/**
 * The slot calendar of an event type: 14 days of the booking window (empty ones included), each
 * with its slots in start order. Past slots (`startsAt <= now`) are left out; a slot overlapping
 * any booking is `busy`.
 */
export function buildSlotCalendar(
  durationMinutes: number,
  bookings: readonly Interval[],
  now: number,
): SlotCalendar {
  const days = windowMidnights(now).map(
    (midnight): SlotDay => ({
      date: ownerDate(midnight),
      slots: daySlots(midnight, durationMinutes)
        .filter((slot) => slot.startsAt > now)
        .map((slot) => ({
          startsAt: new Date(slot.startsAt).toISOString(),
          endsAt: new Date(slot.endsAt).toISOString(),
          status: bookings.some((booking) => overlaps(slot, booking)) ? "busy" : "free",
        })),
    }),
  );
  return { timeZone: OWNER_TIME_ZONE, days };
}
