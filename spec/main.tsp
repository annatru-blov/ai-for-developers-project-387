import "@typespec/http";

using Http;

/**
 * Календарь звонков: владелец описывает типы встреч, гость бронирует свободный слот.
 * Всё время передаётся в UTC (ISO 8601); правила времени считаются по Europe/Moscow.
 */
@service(#{ title: "Календарь звонков" })
namespace CallCalendar;

// ---------- Модели ----------

/** Тип встречи, который владелец предлагает гостям. Неизменяем. */
model EventType {
  @format("uuid") id: string;
  @minLength(1) @maxLength(100) title: string;

  /** Пустая строка, если описания нет. */
  @maxLength(500) description: string;

  @minValue(1) @maxValue(540) durationMinutes: int32;
  createdAt: utcDateTime;
}

/** Тело создания типа встречи. Лишние поля отбрасываются. */
model CreateEventType {
  @minLength(1) @maxLength(100) title: string;
  @maxLength(500) description?: string;
  @minValue(1) @maxValue(540) durationMinutes: int32;
}

/** Бронирование слота гостем. */
model Booking {
  @format("uuid") id: string;
  @format("uuid") eventTypeId: string;
  startsAt: utcDateTime;
  endsAt: utcDateTime;
  @minLength(1) @maxLength(100) guestName: string;
  @format("email") @maxLength(254) guestEmail: string;

  /** Пустая строка, если заметки нет. */
  @maxLength(500) note: string;

  createdAt: utcDateTime;
}

/** Тело создания бронирования. Лишние поля отбрасываются. */
model CreateBooking {
  @format("uuid") eventTypeId: string;
  startsAt: utcDateTime;
  @minLength(1) @maxLength(100) guestName: string;
  @format("email") @maxLength(254) guestEmail: string;
  @maxLength(500) note?: string;
}

/** Дата по времени владельца в формате YYYY-MM-DD. */
@pattern("^\\d{4}-\\d{2}-\\d{2}$")
scalar CalendarDate extends string;

union SlotStatus {
  free: "free",
  busy: "busy",
}

/** Слот не хранится, а вычисляется при запросе. */
model Slot {
  startsAt: utcDateTime;
  endsAt: utcDateTime;
  status: SlotStatus;
}

model SlotDay {
  date: CalendarDate;

  /** Слоты по возрастанию startsAt; прошедшие и вне рабочих часов не попадают. */
  slots: Slot[];
}

/** Календарь слотов типа встречи на 14 дней окна записи, включая пустые дни. */
model SlotCalendar {
  timeZone: "Europe/Moscow";
  days: SlotDay[];
}

// ---------- Ошибки ----------

model FieldError {
  /** Имя поля тела запроса. */
  field: string;

  message: string;
}

/** Тело не прошло проверку. Битый JSON и неверный Content-Type дают пустой fields. */
@error
model ValidationError {
  @statusCode _: 400;
  code: "validation_error";
  message: string;
  fields: FieldError[];
}

/** Старт не на сетке 15 минут, вне рабочих часов, вне окна записи или с секундами. */
@error
model SlotNotOfferedError {
  @statusCode _: 400;
  code: "slot_not_offered";
  message: string;
}

@error
model EventTypeNotFoundError {
  @statusCode _: 404;
  code: "event_type_not_found";
  message: string;
}

/** Слот уже занят пересекающимся бронированием или уже начался. */
@error
model SlotConflictError {
  @statusCode _: 409;
  code: "slot_taken" | "slot_passed";
  message: string;
}

// ---------- Операции ----------

/** Типы встреч по возрастанию createdAt. */
@route("/event-types")
@get
op listEventTypes(): EventType[];

@route("/event-types")
@post
op createEventType(@body body: CreateEventType): {
  @statusCode _: 201;
  @body body: EventType;
} | ValidationError;

@route("/event-types/{id}")
@get
op getEventType(@path id: string): EventType | EventTypeNotFoundError;

/** Слоты на 14 дней окна записи. */
@route("/event-types/{id}/slots")
@get
op getSlotCalendar(@path id: string): SlotCalendar | EventTypeNotFoundError;

@route("/bookings")
@post
op createBooking(@body body: CreateBooking):
  | {
      @statusCode _: 201;
      @body body: Booking;
    }
  | ValidationError
  | SlotNotOfferedError
  | EventTypeNotFoundError
  | SlotConflictError;

/** Предстоящие бронирования (endsAt > сейчас) всех типов по возрастанию startsAt. */
@route("/bookings")
@get
op listUpcomingBookings(): Booking[];
