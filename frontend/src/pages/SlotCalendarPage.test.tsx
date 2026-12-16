import { screen, waitFor, within } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { Booking, CreateBooking, EventType, Slot, SlotCalendar } from "../api/index.ts";
import { renderAppAt } from "../test/render-app.tsx";
import { server } from "../test/server.ts";

const page = () => within(screen.getByRole("main"));

const intro: EventType = {
  id: "5b0e3c0e-8a4f-4d0e-9a52-0a6f1f0c1a01",
  title: "Знакомство",
  description: "Короткий звонок, чтобы познакомиться и понять задачу",
  durationMinutes: 30,
  createdAt: "2026-12-09T07:15:00.000Z",
  archived: false,
};

/** A Moscow wall-clock time of a date as the UTC instant the API sends. */
const msk = (date: string, time: string) => new Date(`${date}T${time}:00+03:00`).toISOString();

function slot(date: string, from: string, to: string, status: Slot["status"] = "free"): Slot {
  return { startsAt: msk(date, from), endsAt: msk(date, to), status };
}

/** The 14-day window from Monday 14 December 2026; days not listed have no slots. */
function calendar(slots: Record<string, Slot[]>): SlotCalendar {
  return {
    timeZone: "Europe/Moscow",
    days: Array.from({ length: 14 }, (_, i) => {
      const date = `2026-12-${String(14 + i).padStart(2, "0")}`;
      return { date, slots: slots[date] ?? [] };
    }),
  };
}

// Monday: only a busy slot. Tuesday: two free slots around a busy one. Wednesday: one free slot.
const week = calendar({
  "2026-12-14": [slot("2026-12-14", "18:00", "18:30", "busy")],
  "2026-12-15": [
    slot("2026-12-15", "10:00", "10:30"),
    slot("2026-12-15", "10:15", "10:45", "busy"),
    slot("2026-12-15", "10:30", "11:00"),
  ],
  "2026-12-16": [slot("2026-12-16", "12:00", "12:30")],
});

function serve({
  eventType = intro,
  slots = week,
}: {
  eventType?: EventType;
  slots?: SlotCalendar;
} = {}) {
  server.use(
    http.get(`/api/event-types/${eventType.id}`, () => HttpResponse.json(eventType)),
    http.get(`/api/event-types/${eventType.id}/slots`, () => HttpResponse.json(slots)),
  );
}

const loadError = "Не удалось загрузить данные. Проверьте подключение и попробуйте ещё раз.";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-14T08:00:00+03:00"));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("Календарь слотов", () => {
  test("показывает тип встречи и открывает первый день окна со свободными слотами", async () => {
    serve();

    renderAppAt(`/book/${intro.id}`);

    expect(
      await page().findByRole("heading", { level: 1, name: "Знакомство" }),
    ).toBeInTheDocument();
    expect(document.title).toBe("Знакомство — Календарь звонков");
    expect(page().getByText("30 мин")).toBeInTheDocument();
    expect(page().getByText(intro.description)).toBeInTheDocument();
    expect(page().getByText("Europe/Moscow (МСК, UTC+3)")).toBeInTheDocument();
    expect(page().getByText("Запись открыта на 14 дней вперёд")).toBeInTheDocument();

    const slots = await page().findByRole("region", { name: "вторник, 15 декабря" });
    const times = within(slots).getAllByRole("button");
    expect(times.map((button) => button.textContent)).toEqual(["10:00", "10:30"]);
  });

  test("зачёркивает дни без свободного времени, но даёт их выбрать", async () => {
    serve();
    const { user } = renderAppAt(`/book/${intro.id}`);
    await page().findByRole("region", { name: "вторник, 15 декабря" });

    const monday = page().getByRole("button", {
      name: "понедельник, 14 декабря, нет свободного времени",
    });
    await user.click(monday);

    const slots = page().getByRole("region", { name: "понедельник, 14 декабря" });
    expect(
      within(slots).getByText("Нет свободного времени. Выберите другой день."),
    ).toBeInTheDocument();
    expect(within(slots).queryByRole("button")).not.toBeInTheDocument();
  });

  test("не даёт выбрать дату вне окна записи", async () => {
    serve();
    renderAppAt(`/book/${intro.id}`);
    await page().findByRole("region", { name: "вторник, 15 декабря" });

    expect(page().getByRole("button", { name: /^воскресенье, 13 декабря/ })).toBeDisabled();
    expect(page().getByRole("button", { name: /^воскресенье, 27 декабря/ })).toBeEnabled();
    expect(page().getByRole("button", { name: /^понедельник, 28 декабря/ })).toBeDisabled();
  });

  test("выбор времени раскрывает «Продолжить», смена дня сбрасывает выбор", async () => {
    serve();
    const { user } = renderAppAt(`/book/${intro.id}`);
    const tuesday = await page().findByRole("region", { name: "вторник, 15 декабря" });
    expect(within(tuesday).queryByRole("button", { name: "Продолжить" })).not.toBeInTheDocument();

    await user.click(within(tuesday).getByRole("button", { name: "10:30" }));

    expect(within(tuesday).getByRole("button", { name: "10:30" })).toHaveFocus();
    expect(within(tuesday).getByRole("button", { name: "Продолжить" })).toBeInTheDocument();

    await user.click(page().getByRole("button", { name: "среда, 16 декабря" }));
    const wednesday = page().getByRole("region", { name: "среда, 16 декабря" });
    expect(within(wednesday).getByRole("button", { name: "12:00" })).toBeInTheDocument();
    expect(page().queryByRole("button", { name: "Продолжить" })).not.toBeInTheDocument();

    await user.click(page().getByRole("button", { name: "вторник, 15 декабря" }));
    expect(page().queryByRole("button", { name: "Продолжить" })).not.toBeInTheDocument();
  });

  test("для архивного типа показывает «Этот тип встречи больше не проводится» и ссылку в каталог", async () => {
    serve({ eventType: { ...intro, archived: true } });

    renderAppAt(`/book/${intro.id}`);

    expect(
      await page().findByRole("heading", {
        level: 1,
        name: "Этот тип встречи больше не проводится",
      }),
    ).toBeInTheDocument();
    expect(page().getByRole("link", { name: "К выбору типа встречи" })).toHaveAttribute(
      "href",
      "/book",
    );
    expect(page().queryByRole("button", { name: "10:00" })).not.toBeInTheDocument();
  });

  test("показывает то же сообщение, если слоты ответили event_type_archived", async () => {
    server.use(
      http.get(`/api/event-types/${intro.id}`, () => HttpResponse.json(intro)),
      http.get(`/api/event-types/${intro.id}/slots`, () =>
        HttpResponse.json(
          { code: "event_type_archived", message: "Event type is archived" },
          { status: 409 },
        ),
      ),
    );

    renderAppAt(`/book/${intro.id}`);

    expect(
      await page().findByRole("heading", {
        level: 1,
        name: "Этот тип встречи больше не проводится",
      }),
    ).toBeInTheDocument();
  });

  test("показывает экран «Тип встречи не найден» для несуществующего типа", async () => {
    server.use(
      http.get("/api/event-types/:id", () =>
        HttpResponse.json(
          { code: "event_type_not_found", message: "Event type not found" },
          { status: 404 },
        ),
      ),
      http.get("/api/event-types/:id/slots", () =>
        HttpResponse.json(
          { code: "event_type_not_found", message: "Event type not found" },
          { status: 404 },
        ),
      ),
    );

    renderAppAt("/book/not-a-uuid");

    const heading = await page().findByRole("heading", {
      level: 1,
      name: "Тип встречи не найден",
    });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(page().getByRole("link", { name: "К выбору типа встречи" })).toHaveAttribute(
      "href",
      "/book",
    );
  });

  test("при ошибке загрузки типа встречи показывает «Повторить» на всю карточку", async () => {
    let fail = true;
    server.use(
      http.get(`/api/event-types/${intro.id}`, () =>
        fail ? new HttpResponse(null, { status: 503 }) : HttpResponse.json(intro),
      ),
      http.get(`/api/event-types/${intro.id}/slots`, () => HttpResponse.json(week)),
    );
    const { user } = renderAppAt(`/book/${intro.id}`);

    const alert = await page().findByRole("alert");
    expect(alert).toHaveTextContent(loadError);
    expect(page().queryByRole("heading", { name: "Знакомство" })).not.toBeInTheDocument();

    fail = false;
    await user.click(within(alert).getByRole("button", { name: "Повторить" }));

    expect(
      await page().findByRole("heading", { level: 1, name: "Знакомство" }),
    ).toBeInTheDocument();
    expect(await page().findByRole("region", { name: "вторник, 15 декабря" })).toBeInTheDocument();
  });

  test("при ошибке загрузки слотов показывает «Повторить» только в колонке слотов", async () => {
    let fail = true;
    server.use(
      http.get(`/api/event-types/${intro.id}`, () => HttpResponse.json(intro)),
      http.get(`/api/event-types/${intro.id}/slots`, () =>
        fail ? HttpResponse.error() : HttpResponse.json(week),
      ),
    );
    const { user } = renderAppAt(`/book/${intro.id}`);

    const alert = await page().findByRole("alert");
    expect(alert).toHaveTextContent(loadError);
    expect(page().getByRole("heading", { level: 1, name: "Знакомство" })).toBeInTheDocument();

    fail = false;
    await user.click(within(alert).getByRole("button", { name: "Повторить" }));

    const slots = await page().findByRole("region", { name: "вторник, 15 декабря" });
    expect(within(slots).getByRole("button", { name: "10:00" })).toBeInTheDocument();
    expect(page().queryByRole("alert")).not.toBeInTheDocument();
  });
});

/** Answers POST /api/bookings as the server would for a valid body and records the bodies. */
function acceptBookings() {
  const bodies: CreateBooking[] = [];
  server.use(
    http.post("/api/bookings", async ({ request }) => {
      const body = (await request.json()) as CreateBooking;
      bodies.push(body);
      const booking: Booking = {
        id: "9d1c2b3a-4e5f-4a6b-8c7d-0e1f2a3b4c5d",
        eventTypeId: body.eventTypeId,
        startsAt: body.startsAt,
        endsAt: new Date(Date.parse(body.startsAt) + 30 * 60_000).toISOString(),
        guestName: body.guestName,
        guestEmail: body.guestEmail,
        note: body.note ?? "",
        createdAt: "2026-12-14T05:00:00.000Z",
      };
      return HttpResponse.json(booking, { status: 201 });
    }),
  );
  return bodies;
}

/** Opens the booking form for Tuesday 15 December, 10:00. */
async function openForm() {
  serve();
  const rendered = renderAppAt(`/book/${intro.id}`);
  const { user } = rendered;
  const tuesday = await page().findByRole("region", { name: "вторник, 15 декабря" });
  await user.click(within(tuesday).getByRole("button", { name: "10:00" }));
  await user.click(within(tuesday).getByRole("button", { name: "Продолжить" }));
  return rendered;
}

const nameInput = () => page().getByRole("textbox", { name: /^Имя/ });
const emailInput = () => page().getByRole("textbox", { name: /^Email/ });
const noteInput = () => page().getByRole("textbox", { name: /^Заметка/ });
const bookButton = () => page().getByRole("button", { name: "Забронировать" });

describe("Бронирование", () => {
  test("гость заполняет форму и видит подтверждение бронирования", async () => {
    const bodies = acceptBookings();
    const { user } = await openForm();

    expect(nameInput()).toHaveFocus();
    expect(page().getByText("вторник, 15 декабря, 10:00–10:30")).toBeInTheDocument();
    expect(page().queryByRole("region", { name: "вторник, 15 декабря" })).not.toBeInTheDocument();
    expect(page().getByText("0/500")).toBeInTheDocument();
    expect(noteInput()).toHaveAttribute("placeholder", "Что обсудить на звонке");

    await user.type(nameInput(), "  Анна Петрова ");
    await user.type(emailInput(), "anna@example.com");
    await user.type(noteInput(), "Ревью PR");
    expect(page().getByText("8/500")).toBeInTheDocument();
    await user.click(bookButton());

    const heading = await page().findByRole("heading", { name: "Вы записаны" });
    await waitFor(() => expect(heading).toHaveFocus());
    expect(document.title).toBe("Вы записаны — Календарь звонков");
    expect(bodies).toEqual([
      {
        eventTypeId: intro.id,
        startsAt: msk("2026-12-15", "10:00"),
        guestName: "Анна Петрова",
        guestEmail: "anna@example.com",
        note: "Ревью PR",
      },
    ]);
    expect(page().getByText("вторник, 15 декабря, 10:00–10:30 (МСК)")).toBeInTheDocument();
    for (const text of ["Знакомство", "30 мин", "Анна Петрова", "anna@example.com", "Ревью PR"]) {
      expect(page().getByText(text)).toBeInTheDocument();
    }
    expect(page().getByRole("link", { name: "Записаться ещё" })).toHaveAttribute("href", "/book");
    expect(page().getByRole("link", { name: "На главную" })).toHaveAttribute("href", "/");
  });

  test("проверяет поля при отправке, затем при вводе, и ставит фокус на первое неверное", async () => {
    const bodies = acceptBookings();
    const { user } = await openForm();

    await user.type(emailInput(), "anna.example.com");
    await user.click(bookButton());

    expect(nameInput()).toHaveFocus();
    expect(nameInput()).toHaveAccessibleDescription("Введите имя");
    expect(emailInput()).toHaveAccessibleDescription("Проверьте email, например anna@example.com");
    expect(bodies).toEqual([]);

    await user.type(nameInput(), "А");
    expect(nameInput()).not.toHaveAttribute("aria-invalid", "true");
    await user.clear(emailInput());
    expect(emailInput()).toHaveAccessibleDescription("Введите email");
    await user.type(emailInput(), "anna@example.com");
    await user.click(noteInput());
    await user.paste("з".repeat(501));
    expect(noteInput()).toHaveAccessibleDescription(/Заметка — не длиннее 500 символов/);

    await user.click(bookButton());
    expect(noteInput()).toHaveFocus();
    expect(bodies).toEqual([]);

    await user.clear(nameInput());
    await user.paste("Я".repeat(101));
    expect(nameInput()).toHaveAccessibleDescription("Имя — не длиннее 100 символов");
  });

  test("раскладывает ошибки полей сервера по полям", async () => {
    server.use(
      http.post("/api/bookings", () =>
        HttpResponse.json(
          {
            code: "validation_error",
            message: "The request body is invalid",
            fields: [{ field: "guestEmail", message: "must be a valid email" }],
          },
          { status: 400 },
        ),
      ),
    );
    const { user } = await openForm();
    await user.type(nameInput(), "Анна");
    await user.type(emailInput(), "anna@example.com");

    await user.click(bookButton());

    await waitFor(() => expect(emailInput()).toHaveFocus());
    expect(emailInput()).toHaveAccessibleDescription("Проверьте email, например anna@example.com");
    expect(page().queryByRole("alert")).not.toBeInTheDocument();
  });

  test("при ошибке сервера без полей показывает «Не удалось отправить форму. Проверьте данные»", async () => {
    server.use(
      http.post("/api/bookings", () =>
        HttpResponse.json(
          { code: "validation_error", message: "The request body is invalid", fields: [] },
          { status: 400 },
        ),
      ),
    );
    const { user } = await openForm();
    await user.type(nameInput(), "Анна");
    await user.type(emailInput(), "anna@example.com");

    await user.click(bookButton());

    expect(await page().findByRole("alert")).toHaveTextContent(
      "Не удалось отправить форму. Проверьте данные",
    );
  });

  test("«← Назад» возвращает в календарь на тот же день и сохраняет данные формы", async () => {
    serve({
      slots: calendar({
        "2026-12-15": [slot("2026-12-15", "10:00", "10:30")],
        "2026-12-16": [slot("2026-12-16", "12:00", "12:30")],
      }),
    });
    const { user } = renderAppAt(`/book/${intro.id}`);
    await page().findByRole("region", { name: "вторник, 15 декабря" });
    await user.click(page().getByRole("button", { name: "среда, 16 декабря" }));
    await user.click(page().getByRole("button", { name: "12:00" }));
    await user.click(page().getByRole("button", { name: "Продолжить" }));
    await user.type(nameInput(), "Анна");
    await user.type(noteInput(), "Ревью");

    await user.click(page().getByRole("button", { name: "← Назад" }));

    const wednesday = page().getByRole("region", { name: "среда, 16 декабря" });
    expect(within(wednesday).getByRole("button", { name: "12:00" })).toHaveFocus();
    await user.click(within(wednesday).getByRole("button", { name: "Продолжить" }));
    expect(nameInput()).toHaveValue("Анна");
    expect(noteInput()).toHaveValue("Ревью");
  });

  test.each([
    [409, "slot_taken", "Это время только что заняли. Выберите другое."],
    [409, "slot_passed", "Это время уже прошло. Выберите другое."],
    [400, "slot_not_offered", "Это время больше недоступно. Выберите другое."],
  ])(
    "при %i %s возвращает в календарь на тот же день с новыми слотами и данными формы",
    async (status, code, message) => {
      let slotsRequests = 0;
      const before = calendar({
        "2026-12-15": [slot("2026-12-15", "10:00", "10:30")],
        "2026-12-16": [slot("2026-12-16", "12:00", "12:30"), slot("2026-12-16", "12:30", "13:00")],
      });
      const after = calendar({
        "2026-12-15": [slot("2026-12-15", "10:00", "10:30")],
        "2026-12-16": [
          slot("2026-12-16", "12:00", "12:30", "busy"),
          slot("2026-12-16", "12:30", "13:00"),
        ],
      });
      server.use(
        http.get(`/api/event-types/${intro.id}`, () => HttpResponse.json(intro)),
        http.get(`/api/event-types/${intro.id}/slots`, () =>
          HttpResponse.json(slotsRequests++ === 0 ? before : after),
        ),
        http.post("/api/bookings", () => HttpResponse.json({ code, message: "x" }, { status })),
      );
      const { user } = renderAppAt(`/book/${intro.id}`);
      await page().findByRole("region", { name: "вторник, 15 декабря" });
      await user.click(page().getByRole("button", { name: "среда, 16 декабря" }));
      await user.click(page().getByRole("button", { name: "12:00" }));
      await user.click(page().getByRole("button", { name: "Продолжить" }));
      await user.type(nameInput(), "Анна");
      await user.type(emailInput(), "anna@example.com");
      await user.type(noteInput(), "Ревью");

      await user.click(bookButton());

      const wednesday = await page().findByRole("region", { name: "среда, 16 декабря" });
      const alert = page().getByRole("alert");
      expect(alert).toHaveTextContent(message);
      await waitFor(() => expect(alert).toHaveFocus());
      expect(slotsRequests).toBe(2);
      expect(
        within(wednesday)
          .getAllByRole("button")
          .map((b) => b.textContent),
      ).toEqual(["12:30"]);
      expect(page().queryByRole("button", { name: "Продолжить" })).not.toBeInTheDocument();

      await user.click(within(wednesday).getByRole("button", { name: "12:30" }));
      await user.click(within(wednesday).getByRole("button", { name: "Продолжить" }));
      expect(page().getByText("среда, 16 декабря, 12:30–13:00")).toBeInTheDocument();
      expect(nameInput()).toHaveValue("Анна");
      expect(emailInput()).toHaveValue("anna@example.com");
      expect(noteInput()).toHaveValue("Ревью");
      expect(page().queryByRole("alert")).not.toBeInTheDocument();
    },
  );

  test("при ошибке сети показывает сообщение над формой и сохраняет данные", async () => {
    let fail = true;
    const bodies: unknown[] = [];
    server.use(
      http.post("/api/bookings", async ({ request }) => {
        if (fail) return HttpResponse.error();
        bodies.push(await request.json());
        return new HttpResponse(null, { status: 503 });
      }),
    );
    const { user } = await openForm();
    await user.type(nameInput(), "Анна");
    await user.type(emailInput(), "anna@example.com");

    await user.click(bookButton());

    expect(await page().findByRole("alert")).toHaveTextContent(
      "Не удалось отправить. Проверьте подключение и попробуйте ещё раз.",
    );
    expect(nameInput()).toHaveValue("Анна");
    expect(emailInput()).toHaveValue("anna@example.com");
    expect(bookButton()).toBeEnabled();

    fail = false;
    await user.click(bookButton());
    await waitFor(() => expect(bodies).toHaveLength(1));
    expect(page().getByRole("alert")).toHaveTextContent("Не удалось отправить.");
  });

  test("показывает «Тип встречи не найден», если тип пропал при отправке", async () => {
    server.use(
      http.post("/api/bookings", () =>
        HttpResponse.json(
          { code: "event_type_not_found", message: "Event type not found" },
          { status: 404 },
        ),
      ),
    );
    const { user } = await openForm();
    await user.type(nameInput(), "Анна");
    await user.type(emailInput(), "anna@example.com");

    await user.click(bookButton());

    expect(
      await page().findByRole("heading", { level: 1, name: "Тип встречи не найден" }),
    ).toBeInTheDocument();
  });

  test("показывает «Этот тип встречи больше не проводится», если тип архивировали при отправке", async () => {
    server.use(
      http.post("/api/bookings", () =>
        HttpResponse.json(
          { code: "event_type_archived", message: "Event type is archived" },
          { status: 409 },
        ),
      ),
    );
    const { user } = await openForm();
    await user.type(nameInput(), "Анна");
    await user.type(emailInput(), "anna@example.com");

    await user.click(bookButton());

    expect(
      await page().findByRole("heading", {
        level: 1,
        name: "Этот тип встречи больше не проводится",
      }),
    ).toBeInTheDocument();
    expect(page().getByRole("link", { name: "К выбору типа встречи" })).toHaveAttribute(
      "href",
      "/book",
    );
    expect(page().queryByRole("heading", { name: "Вы записаны" })).not.toBeInTheDocument();
  });

  test("во время отправки блокирует форму и не отправляет второй запрос", async () => {
    let requests = 0;
    let answer: () => void = () => {};
    server.use(
      http.post("/api/bookings", async () => {
        requests++;
        await new Promise<void>((resolve) => {
          answer = resolve;
        });
        return HttpResponse.json({ code: "slot_taken", message: "x" }, { status: 409 });
      }),
    );
    const { user } = await openForm();
    await user.type(nameInput(), "Анна");
    await user.type(emailInput(), "anna@example.com");

    await user.click(bookButton());
    await waitFor(() => expect(requests).toBe(1));
    expect(bookButton()).toHaveAttribute("data-loading", "true");
    expect(nameInput()).toBeDisabled();
    expect(emailInput()).toBeDisabled();
    expect(noteInput()).toBeDisabled();
    expect(page().getByRole("button", { name: "← Назад" })).toBeDisabled();
    await user.click(bookButton());
    expect(requests).toBe(1);

    answer();
    expect(await page().findByRole("alert")).toHaveTextContent("Это время только что заняли.");
    expect(requests).toBe(1);
  });
});
