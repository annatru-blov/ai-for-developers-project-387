import Fastify, { type FastifyInstance, type FastifyServerOptions } from "fastify";
import type { components, operations } from "./api/schema.gen.ts";
import { buildSlotCalendar, isOfferedStart } from "./slots.ts";
import { type Booking, createMemoryStore, type EventType, type Store } from "./store.ts";
import { ajvOptions, contractSchema, registerValidation, trimStringFields } from "./validation.ts";

type ListEventTypesResponse =
  operations["listEventTypes"]["responses"][200]["content"]["application/json"];
type EventTypeNotFoundError = components["schemas"]["EventTypeNotFoundError"];
type CreateEventTypeBody =
  operations["createEventType"]["requestBody"]["content"]["application/json"];
type EventTypeArchivedError = components["schemas"]["EventTypeArchivedError"];
type SlotNotOfferedError = components["schemas"]["SlotNotOfferedError"];
type SlotConflictError = components["schemas"]["SlotConflictError"];
type CreateBookingBody = operations["createBooking"]["requestBody"]["content"]["application/json"];
type ListUpcomingBookingsResponse =
  operations["listUpcomingBookings"]["responses"][200]["content"]["application/json"];

export type ContractOptions = {
  /** The clock: current time in milliseconds since the epoch. Tests pass a frozen one. */
  now?: () => number;
  store?: Store;
};

export type AppOptions = FastifyServerOptions & ContractOptions;

/** The contract API, unprefixed: what tests reach through `app.inject()`. */
export function buildApp({ now, store, ...opts }: AppOptions = {}) {
  const app = Fastify({ ...opts, ajv: ajvOptions });
  registerContractApi(app, { now, store });
  return app;
}

/**
 * Registers the contract's routes, `/health` and request validation on `app`. The instance must be
 * created with `ajvOptions`.
 */
export function registerContractApi(
  app: FastifyInstance,
  { now = Date.now, store = createMemoryStore() }: ContractOptions = {},
) {
  registerValidation(app);

  app.get("/health", async () => ({ status: "ok" }));

  app.get<{ Querystring: { includeArchived?: string } }>(
    "/event-types",
    {
      // Query values are strings (no coercion), so the contract's boolean is spelled out as an enum.
      schema: {
        querystring: {
          type: "object",
          properties: { includeArchived: { type: "string", enum: ["true", "false"] } },
        },
      },
    },
    async (request): Promise<ListEventTypesResponse> =>
      store
        .listEventTypes()
        .filter((eventType) => request.query.includeArchived === "true" || !eventType.archived)
        .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt)),
  );

  app.post<{ Body: CreateEventTypeBody }>(
    "/event-types",
    {
      schema: { body: contractSchema("CreateEventType") },
      preValidation: trimStringFields,
    },
    async (request, reply) => {
      const { title, description = "", durationMinutes } = request.body;
      const eventType: EventType = {
        id: crypto.randomUUID(),
        title,
        description,
        durationMinutes,
        createdAt: new Date(now()).toISOString(),
        archived: false,
      };
      store.addEventType(eventType);
      return reply.code(201).send(eventType);
    },
  );

  app.get<{ Params: { id: string } }>("/event-types/:id", async (request, reply) => {
    const eventType = store.findEventType(request.params.id);
    if (eventType === undefined) return reply.code(404).send(eventTypeNotFound);
    return eventType;
  });

  for (const [action, archived] of [
    ["archive", true],
    ["unarchive", false],
  ] as const) {
    app.post<{ Params: { id: string } }>(`/event-types/:id/${action}`, async (request, reply) => {
      const eventType = store.setArchived(request.params.id, archived);
      if (eventType === undefined) return reply.code(404).send(eventTypeNotFound);
      return eventType;
    });
  }

  app.get<{ Params: { id: string } }>("/event-types/:id/slots", async (request, reply) => {
    const eventType = store.findEventType(request.params.id);
    if (eventType === undefined) return reply.code(404).send(eventTypeNotFound);
    if (eventType.archived) return reply.code(409).send(eventTypeArchived);
    const bookings = store.listBookings().map((booking) => ({
      startsAt: Date.parse(booking.startsAt),
      endsAt: Date.parse(booking.endsAt),
    }));
    return buildSlotCalendar(eventType.durationMinutes, bookings, now());
  });

  app.get(
    "/bookings",
    async (): Promise<ListUpcomingBookingsResponse> =>
      store
        .listBookings()
        .filter((booking) => Date.parse(booking.endsAt) > now())
        .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt)),
  );

  app.post<{ Body: CreateBookingBody }>(
    "/bookings",
    {
      schema: { body: contractSchema("CreateBooking") },
      preValidation: trimStringFields,
    },
    async (request, reply) => {
      const { eventTypeId, startsAt, guestName, guestEmail, note = "" } = request.body;
      const eventType = store.findEventType(eventTypeId);
      if (eventType === undefined) return reply.code(404).send(eventTypeNotFound);
      if (eventType.archived) return reply.code(409).send(eventTypeArchived);
      const start = Date.parse(startsAt);
      if (!isOfferedStart(start, eventType.durationMinutes, now())) {
        return reply.code(400).send(slotNotOffered);
      }
      if (start <= now()) return reply.code(409).send(slotPassed);
      const booking: Booking = {
        id: crypto.randomUUID(),
        eventTypeId,
        startsAt: new Date(start).toISOString(),
        endsAt: new Date(start + eventType.durationMinutes * 60_000).toISOString(),
        guestName,
        guestEmail,
        note,
        createdAt: new Date(now()).toISOString(),
      };
      if (!store.addBookingIfFree(booking)) return reply.code(409).send(slotTaken);
      return reply.code(201).send(booking);
    },
  );
}

const eventTypeNotFound: EventTypeNotFoundError = {
  code: "event_type_not_found",
  message: "Event type not found",
};

const eventTypeArchived: EventTypeArchivedError = {
  code: "event_type_archived",
  message: "Event type is archived",
};

const slotNotOffered: SlotNotOfferedError = {
  code: "slot_not_offered",
  message: "The start is not a slot the calendar offers",
};

const slotPassed: SlotConflictError = {
  code: "slot_passed",
  message: "The slot has already started",
};

const slotTaken: SlotConflictError = {
  code: "slot_taken",
  message: "The slot overlaps an existing booking",
};
