import { screen, waitFor, within } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type { Booking, EventType } from "../api/index.ts";
import { renderAppAt } from "../test/render-app.tsx";
import { server } from "../test/server.ts";

const page = () => within(screen.getByRole("main"));
const typesSection = () => within(page().getByRole("region", { name: "Типы встреч" }));
const bookingsSection = () =>
  within(page().getByRole("region", { name: "Предстоящие бронирования" }));

const intro: EventType = {
  id: "5b0e3c0e-8a4f-4d0e-9a52-0a6f1f0c1a01",
  title: "Знакомство",
  description: "Короткий звонок, чтобы познакомиться и понять задачу",
  durationMinutes: 30,
  createdAt: "2026-12-09T07:15:00.000Z",
  archived: false,
};

const review: EventType = {
  id: "7c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e04",
  title: "Разбор кода",
  description: "",
  durationMinutes: 90,
  createdAt: "2026-12-10T12:00:00.000Z",
  archived: false,
};

const created: EventType = {
  id: "9e8d7c6b-5a49-4382-9170-6f5e4d3c2b1a",
  title: "Консультация",
  description: "Обсудим архитектуру",
  durationMinutes: 90,
  createdAt: "2026-12-14T05:00:00.000Z",
  archived: false,
};

const loadError = "Не удалось загрузить данные. Проверьте подключение и попробуйте ещё раз.";
const submitError = "Не удалось отправить. Проверьте подключение и попробуйте ещё раз.";

function listing(eventTypes: EventType[]) {
  return http.get("/api/event-types", () => HttpResponse.json(eventTypes));
}

function upcoming(bookings: Booking[]) {
  return http.get("/api/bookings", () => HttpResponse.json(bookings));
}

/** Under way at 10:15 МСК on Monday 14 December. */
const ongoing: Booking = {
  id: "0a1b2c3d-4e5f-4a6b-8c7d-8e9f0a1b2c3d",
  eventTypeId: intro.id,
  startsAt: "2026-12-14T07:00:00.000Z",
  endsAt: "2026-12-14T07:30:00.000Z",
  guestName: "Анна Петрова",
  guestEmail: "anna@example.com",
  note: "",
  createdAt: "2026-12-10T09:00:00.000Z",
};

const tomorrow: Booking = {
  id: "1b2c3d4e-5f6a-4b7c-9d8e-9f0a1b2c3d4e",
  eventTypeId: review.id,
  startsAt: "2026-12-15T11:00:00.000Z",
  endsAt: "2026-12-15T12:30:00.000Z",
  guestName: "Борис",
  guestEmail: "boris@example.com",
  note: "Первая строка\nВторая строка",
  createdAt: "2026-12-11T09:00:00.000Z",
};

// The bookings section loads on every /admin visit; tests of the types section don't care about it.
beforeEach(() => {
  server.use(upcoming([]));
});

describe("Админка: предстоящие бронирования", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-14T10:15:00+03:00"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test("показывает бронирования в порядке начала с названием типа, почтой и заметкой", async () => {
    server.use(listing([intro, review]), upcoming([ongoing, tomorrow]));

    renderAppAt("/admin");

    const table = within(await bookingsSection().findByRole("table"));
    expect(table.getAllByRole("columnheader").map((th) => th.textContent)).toEqual([
      "Дата и время",
      "Тип встречи",
      "Имя",
      "Email",
      "Заметка",
    ]);
    const [first, second] = table
      .getAllByRole("row")
      .slice(1)
      .map((row) => within(row));

    expect(first.getByText("пн, 14 дек, 10:00–10:30")).toBeInTheDocument();
    expect(first.getByText("Знакомство")).toBeInTheDocument();
    expect(first.getByText("Анна Петрова")).toBeInTheDocument();
    expect(first.getByRole("link", { name: "anna@example.com" })).toHaveAttribute(
      "href",
      "mailto:anna@example.com",
    );
    expect(first.getByText("—")).toBeInTheDocument();

    expect(second.getByText("вт, 15 дек, 14:00–15:30")).toBeInTheDocument();
    expect(second.getByText("Разбор кода")).toBeInTheDocument();
    expect(second.getByText("Борис")).toBeInTheDocument();
    const note = second.getByText(/Первая строка/);
    expect(note.textContent).toBe("Первая строка\nВторая строка");
    expect(note).toHaveStyle({ whiteSpace: "pre-wrap" });
  });

  test("отмечает бронирование, которое уже идёт", async () => {
    server.use(listing([intro, review]), upcoming([ongoing, tomorrow]));

    renderAppAt("/admin");

    const rows = within(await bookingsSection().findByRole("table"))
      .getAllByRole("row")
      .slice(1);
    expect(within(rows[0]).getByText("Идёт сейчас")).toBeInTheDocument();
    expect(within(rows[1]).queryByText("Идёт сейчас")).not.toBeInTheDocument();
  });

  test("без бронирований показывает пустое состояние со ссылкой на каталог", async () => {
    server.use(listing([intro]), upcoming([]));

    renderAppAt("/admin");

    expect(await bookingsSection().findByText("Предстоящих бронирований нет")).toBeInTheDocument();
    expect(bookingsSection().getByRole("link")).toHaveAttribute("href", "/book");
    expect(bookingsSection().queryByRole("table")).not.toBeInTheDocument();
  });

  test("«Обновить» оставляет старую таблицу до ответа и показывает новые данные", async () => {
    let respond: () => void = () => {};
    let calls = 0;
    server.use(
      listing([intro, review]),
      http.get("/api/bookings", () => {
        calls += 1;
        if (calls === 1) return HttpResponse.json([ongoing]);
        return new Promise<Response>((resolve) => {
          respond = () => resolve(HttpResponse.json([ongoing, tomorrow]));
        });
      }),
    );
    const { user } = renderAppAt("/admin");

    expect(await bookingsSection().findByText("Анна Петрова")).toBeInTheDocument();
    const refresh = bookingsSection().getByRole("button", { name: "Обновить" });
    await user.click(refresh);

    await waitFor(() => expect(refresh).toHaveAttribute("data-loading", "true"));
    expect(bookingsSection().getByText("Анна Петрова")).toBeInTheDocument();

    respond();
    expect(await bookingsSection().findByText("Борис")).toBeInTheDocument();
    expect(refresh).not.toHaveAttribute("data-loading");
  });

  test("при ошибке бронирований «Повторить» перезапрашивает только их, типы не затронуты", async () => {
    let failing = true;
    let typeCalls = 0;
    server.use(
      http.get("/api/event-types", () => {
        typeCalls += 1;
        return HttpResponse.json([intro]);
      }),
      http.get("/api/bookings", () =>
        failing ? HttpResponse.error() : HttpResponse.json([ongoing]),
      ),
    );
    const { user } = renderAppAt("/admin");

    const alert = await bookingsSection().findByRole("alert");
    expect(alert).toHaveTextContent(loadError);
    expect(await typesSection().findByRole("link", { name: "Знакомство" })).toBeInTheDocument();
    const typeCallsBeforeRetry = typeCalls;

    failing = false;
    await user.click(within(alert).getByRole("button", { name: "Повторить" }));

    expect(await bookingsSection().findByText("Анна Петрова")).toBeInTheDocument();
    expect(bookingsSection().queryByRole("alert")).not.toBeInTheDocument();
    expect(typeCalls).toBe(typeCallsBeforeRetry);
  });

  test("при ошибке типов встреч «Повторить» в бронированиях перезапрашивает только типы", async () => {
    let failing = true;
    let bookingCalls = 0;
    server.use(
      http.get("/api/event-types", () =>
        failing ? HttpResponse.json({}, { status: 500 }) : HttpResponse.json([intro]),
      ),
      http.get("/api/bookings", () => {
        bookingCalls += 1;
        return HttpResponse.json([ongoing]);
      }),
    );
    const { user } = renderAppAt("/admin");

    const alert = await bookingsSection().findByRole("alert");
    expect(alert).toHaveTextContent(loadError);

    failing = false;
    await user.click(within(alert).getByRole("button", { name: "Повторить" }));

    expect(await bookingsSection().findByText("Знакомство")).toBeInTheDocument();
    expect(bookingCalls).toBe(1);
  });
});

async function openCreateModal(user: ReturnType<typeof renderAppAt>["user"]) {
  await user.click(await typesSection().findByRole("button", { name: "Создать тип встречи" }));
  return within(await screen.findByRole("dialog", { name: "Создать тип встречи" }));
}

describe("Админка: типы встреч", () => {
  test("показывает таблицу типов встреч, новые первыми", async () => {
    server.use(listing([intro, review]));

    renderAppAt("/admin");

    expect(page().getByRole("heading", { level: 1, name: "Админка" })).toBeInTheDocument();
    expect(document.title).toBe("Админка — Календарь звонков");

    const table = within(await typesSection().findByRole("table"));
    const rows = table.getAllByRole("row").slice(1);
    expect(rows).toHaveLength(2);

    const [first, second] = rows.map((row) => within(row));
    expect(first.getByRole("link", { name: "Разбор кода" })).toHaveAttribute(
      "href",
      `/book/${review.id}`,
    );
    expect(first.getByText("1 ч 30 мин")).toBeInTheDocument();
    expect(second.getByRole("link", { name: "Знакомство" })).toHaveAttribute(
      "href",
      `/book/${intro.id}`,
    );
    expect(second.getByText("30 мин")).toBeInTheDocument();
    expect(second.getByText(intro.description)).toBeInTheDocument();
  });

  test("без типов показывает пустое состояние с кнопкой создания", async () => {
    server.use(listing([]));

    renderAppAt("/admin");

    expect(await typesSection().findByText("Типов встреч пока нет")).toBeInTheDocument();
    expect(typesSection().getByRole("button", { name: "Создать тип встречи" })).toBeInTheDocument();
    expect(typesSection().queryByRole("table")).not.toBeInTheDocument();
  });

  test("при ошибке сервера предлагает повторить и после успеха показывает типы", async () => {
    let failing = true;
    server.use(
      http.get("/api/event-types", () =>
        failing
          ? HttpResponse.json({ message: "boom" }, { status: 503 })
          : HttpResponse.json([intro]),
      ),
    );

    const { user } = renderAppAt("/admin");

    const alert = await typesSection().findByRole("alert");
    expect(alert).toHaveTextContent(loadError);

    failing = false;
    await user.click(within(alert).getByRole("button", { name: "Повторить" }));

    expect(await typesSection().findByRole("link", { name: "Знакомство" })).toBeInTheDocument();
    expect(typesSection().queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("Админка: создание типа встречи", () => {
  test("создаёт тип встречи и показывает его первым без перезагрузки", async () => {
    let sent: unknown;
    server.use(
      listing([intro]),
      http.post("/api/event-types", async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json(created, { status: 201 });
      }),
    );
    const { user } = renderAppAt("/admin");

    const dialog = await openCreateModal(user);
    const title = dialog.getByRole("textbox", { name: "Название" });
    await waitFor(() => expect(title).toHaveFocus());

    await user.type(title, "Консультация");
    await user.type(dialog.getByRole("textbox", { name: "Описание" }), "Обсудим архитектуру");
    expect(dialog.getByText("19 / 500")).toBeInTheDocument();
    await user.type(dialog.getByRole("textbox", { name: "Длительность, мин" }), "90");
    expect(dialog.getByText("= 1 ч 30 мин")).toBeInTheDocument();

    await user.click(dialog.getByRole("button", { name: "Создать" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(sent).toEqual({
      title: "Консультация",
      description: "Обсудим архитектуру",
      durationMinutes: 90,
    });
    expect(await screen.findByText("Тип встречи создан")).toBeInTheDocument();

    const rows = within(typesSection().getByRole("table")).getAllByRole("row").slice(1);
    expect(rows).toHaveLength(2);
    expect(within(rows[0]).getByRole("link", { name: "Консультация" })).toBeInTheDocument();
    expect(within(rows[1]).getByRole("link", { name: "Знакомство" })).toBeInTheDocument();
    await waitFor(() =>
      expect(typesSection().getByRole("button", { name: "Создать тип встречи" })).toHaveFocus(),
    );
  });

  test("из пустого состояния создаёт первый тип и возвращает фокус на кнопку создания", async () => {
    server.use(
      listing([]),
      http.post("/api/event-types", () => HttpResponse.json(created, { status: 201 })),
    );
    const { user } = renderAppAt("/admin");

    const dialog = await openCreateModal(user);
    await user.type(dialog.getByRole("textbox", { name: "Название" }), "Консультация");
    await user.type(dialog.getByRole("textbox", { name: "Длительность, мин" }), "90");
    await user.click(dialog.getByRole("button", { name: "Создать" }));

    expect(await typesSection().findByRole("link", { name: "Консультация" })).toBeInTheDocument();
    expect(typesSection().queryByText("Типов встреч пока нет")).not.toBeInTheDocument();
    await waitFor(() =>
      expect(typesSection().getByRole("button", { name: "Создать тип встречи" })).toHaveFocus(),
    );
  });

  test("проверяет поля при отправке, затем при каждом изменении", async () => {
    let posted = false;
    server.use(
      listing([]),
      http.post("/api/event-types", () => {
        posted = true;
        return HttpResponse.json(created, { status: 201 });
      }),
    );
    const { user } = renderAppAt("/admin");

    const dialog = await openCreateModal(user);
    const title = dialog.getByRole("textbox", { name: "Название" });
    const duration = dialog.getByRole("textbox", { name: "Длительность, мин" });

    await user.type(title, "  ");
    expect(dialog.queryByText("Введите название")).not.toBeInTheDocument();

    await user.click(dialog.getByRole("button", { name: "Создать" }));

    expect(dialog.getByText("Введите название")).toBeInTheDocument();
    expect(dialog.getByText("Укажите длительность")).toBeInTheDocument();
    expect(title).toHaveAttribute("aria-invalid", "true");
    expect(title).toHaveFocus();
    expect(posted).toBe(false);

    await user.type(title, "Звонок");
    expect(dialog.queryByText("Введите название")).not.toBeInTheDocument();

    await user.type(duration, "541");
    expect(dialog.getByText("От 1 до 540 минут")).toBeInTheDocument();
    await user.clear(duration);
    await user.type(duration, "540");
    expect(dialog.queryByText("От 1 до 540 минут")).not.toBeInTheDocument();
    expect(dialog.getByText("= 9 ч")).toBeInTheDocument();
  });

  test("показывает ошибки полей от сервера под полями", async () => {
    server.use(
      listing([]),
      http.post("/api/event-types", () =>
        HttpResponse.json(
          {
            code: "validation_error",
            message: "The request body is invalid",
            fields: [{ field: "title", message: "must be at most 100 characters" }],
          },
          { status: 400 },
        ),
      ),
    );
    const { user } = renderAppAt("/admin");

    const dialog = await openCreateModal(user);
    await user.type(dialog.getByRole("textbox", { name: "Название" }), "Звонок");
    await user.type(dialog.getByRole("textbox", { name: "Длительность, мин" }), "30");
    await user.click(dialog.getByRole("button", { name: "Создать" }));

    expect(await dialog.findByText("Проверьте название")).toBeInTheDocument();
    expect(dialog.queryByText("must be at most 100 characters")).not.toBeInTheDocument();
    expect(dialog.getByRole("textbox", { name: "Название" })).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  test("при ошибке сети показывает Alert в окне и сохраняет данные", async () => {
    let failing = true;
    server.use(
      listing([]),
      http.post("/api/event-types", () =>
        failing ? HttpResponse.error() : HttpResponse.json(created, { status: 201 }),
      ),
    );
    const { user } = renderAppAt("/admin");

    const dialog = await openCreateModal(user);
    await user.type(dialog.getByRole("textbox", { name: "Название" }), "Консультация");
    await user.type(dialog.getByRole("textbox", { name: "Описание" }), "Обсудим архитектуру");
    await user.type(dialog.getByRole("textbox", { name: "Длительность, мин" }), "90");
    await user.click(dialog.getByRole("button", { name: "Создать" }));

    expect(await dialog.findByRole("alert")).toHaveTextContent(submitError);
    expect(dialog.getByRole("textbox", { name: "Название" })).toHaveValue("Консультация");
    expect(dialog.getByRole("textbox", { name: "Описание" })).toHaveValue("Обсудим архитектуру");
    expect(dialog.getByRole("textbox", { name: "Длительность, мин" })).toHaveValue("90");
    expect(dialog.getByRole("button", { name: "Создать" })).toBeEnabled();

    failing = false;
    await user.click(dialog.getByRole("button", { name: "Создать" }));

    expect(await typesSection().findByRole("link", { name: "Консультация" })).toBeInTheDocument();
  });

  test("на 5xx при отправке показывает тот же Alert", async () => {
    server.use(
      listing([]),
      http.post("/api/event-types", () => HttpResponse.json({}, { status: 500 })),
    );
    const { user } = renderAppAt("/admin");

    const dialog = await openCreateModal(user);
    await user.type(dialog.getByRole("textbox", { name: "Название" }), "Звонок");
    await user.type(dialog.getByRole("textbox", { name: "Длительность, мин" }), "30");
    await user.click(dialog.getByRole("button", { name: "Создать" }));

    expect(await dialog.findByRole("alert")).toHaveTextContent(submitError);
  });

  test("во время отправки окно не закрывается, поля недоступны", async () => {
    let respond: () => void = () => {};
    server.use(
      listing([]),
      http.post(
        "/api/event-types",
        () =>
          new Promise<Response>((resolve) => {
            respond = () => resolve(HttpResponse.json(created, { status: 201 }));
          }),
      ),
    );
    const { user } = renderAppAt("/admin");

    const dialog = await openCreateModal(user);
    await user.type(dialog.getByRole("textbox", { name: "Название" }), "Звонок");
    await user.type(dialog.getByRole("textbox", { name: "Длительность, мин" }), "30");
    await user.click(dialog.getByRole("button", { name: "Создать" }));

    await waitFor(() => expect(dialog.getByRole("textbox", { name: "Название" })).toBeDisabled());
    await user.keyboard("{Escape}");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(dialog.queryByRole("button", { name: /Закрыть/ })).not.toBeInTheDocument();

    respond();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });
});

describe("Админка: архив типов встреч", () => {
  const archivedIntro: EventType = { ...intro, archived: true };

  test("просит у API и архивные типы, у архивного показывает «В архиве» и «Вернуть»", async () => {
    let includeArchived: string | null = null;
    server.use(
      http.get("/api/event-types", ({ request }) => {
        includeArchived = new URL(request.url).searchParams.get("includeArchived");
        return HttpResponse.json([archivedIntro, review]);
      }),
    );

    renderAppAt("/admin");

    const rows = within(await typesSection().findByRole("table")).getAllByRole("row");
    expect(includeArchived).toBe("true");
    const rowOf = (title: string) => {
      const found = rows.find((row) => within(row).queryByText(title));
      if (found === undefined) throw new Error(`No row for ${title}`);
      return within(found);
    };
    const archivedRow = rowOf("Знакомство");
    expect(archivedRow.getByText("В архиве")).toBeInTheDocument();
    expect(archivedRow.getByRole("button", { name: "Вернуть: Знакомство" })).toBeInTheDocument();
    const activeRow = rowOf("Разбор кода");
    expect(activeRow.queryByText("В архиве")).not.toBeInTheDocument();
    expect(
      activeRow.getByRole("button", { name: "Снять с записи: Разбор кода" }),
    ).toBeInTheDocument();
  });

  test("«Снять с записи» архивирует тип и показывает пометку «В архиве»", async () => {
    server.use(
      listing([intro]),
      http.post(`/api/event-types/${intro.id}/archive`, () => HttpResponse.json(archivedIntro)),
    );
    const { user } = renderAppAt("/admin");

    await user.click(
      await typesSection().findByRole("button", { name: "Снять с записи: Знакомство" }),
    );

    expect(await typesSection().findByText("В архиве")).toBeInTheDocument();
    expect(typesSection().getByRole("button", { name: "Вернуть: Знакомство" })).toBeInTheDocument();
  });

  test("«Вернуть» возвращает тип из архива, пометка «В архиве» исчезает", async () => {
    server.use(
      listing([archivedIntro]),
      http.post(`/api/event-types/${intro.id}/unarchive`, () => HttpResponse.json(intro)),
    );
    const { user } = renderAppAt("/admin");

    await user.click(await typesSection().findByRole("button", { name: "Вернуть: Знакомство" }));

    expect(
      await typesSection().findByRole("button", { name: "Снять с записи: Знакомство" }),
    ).toBeInTheDocument();
    expect(typesSection().queryByText("В архиве")).not.toBeInTheDocument();
  });

  test("показывает ошибку, если тип не удалось архивировать", async () => {
    server.use(
      listing([intro]),
      http.post(`/api/event-types/${intro.id}/archive`, () =>
        HttpResponse.json({}, { status: 500 }),
      ),
    );
    const { user } = renderAppAt("/admin");

    await user.click(
      await typesSection().findByRole("button", { name: "Снять с записи: Знакомство" }),
    );

    expect(
      await screen.findByText("Не удалось изменить тип встречи. Попробуйте ещё раз."),
    ).toBeInTheDocument();
    expect(typesSection().queryByText("В архиве")).not.toBeInTheDocument();
  });

  test("бронирование архивного типа показывается с настоящим названием", async () => {
    server.use(listing([archivedIntro]), upcoming([ongoing]));

    renderAppAt("/admin");

    const row = within((await bookingsSection().findAllByRole("row"))[1]);
    expect(row.getByText("Знакомство")).toBeInTheDocument();
  });
});
