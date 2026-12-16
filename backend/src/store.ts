import type { components } from "./api/schema.gen.ts";
import { type Interval, overlaps } from "./slots.ts";

export type EventType = components["schemas"]["EventType"];
export type Booking = components["schemas"]["Booking"];

/** Data of the app. It lives in process memory, so a restart resets it. */
export type Store = {
  addEventType(eventType: EventType): void;
  /** Event types in insertion order. */
  listEventTypes(): EventType[];
  findEventType(id: string): EventType | undefined;
  /** Sets the archive state of an event type and returns it, or undefined for an unknown id. */
  setArchived(id: string, archived: boolean): EventType | undefined;
  /**
   * Saves the booking unless it overlaps a booking of any event type, and tells whether it did.
   * The check and the insert are one synchronous step, so of two concurrent requests for
   * overlapping times only one gets in.
   */
  addBookingIfFree(booking: Booking): boolean;
  /** Bookings of all event types in insertion order. */
  listBookings(): Booking[];
};

export function createMemoryStore(): Store {
  const eventTypes: EventType[] = [];
  const bookings: Booking[] = [];

  return {
    addEventType(eventType) {
      eventTypes.push(eventType);
    },
    listEventTypes() {
      return [...eventTypes];
    },
    findEventType(id) {
      return eventTypes.find((eventType) => eventType.id === id);
    },
    setArchived(id, archived) {
      const eventType = eventTypes.find((candidate) => candidate.id === id);
      if (eventType !== undefined) eventType.archived = archived;
      return eventType;
    },
    addBookingIfFree(booking) {
      const interval = toInterval(booking);
      if (bookings.some((existing) => overlaps(toInterval(existing), interval))) return false;
      bookings.push(booking);
      return true;
    },
    listBookings() {
      return [...bookings];
    },
  };
}

function toInterval(booking: Booking): Interval {
  return { startsAt: Date.parse(booking.startsAt), endsAt: Date.parse(booking.endsAt) };
}
