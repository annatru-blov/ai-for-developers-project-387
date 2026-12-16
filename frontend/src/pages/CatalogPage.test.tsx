import { screen, within } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { describe, expect, test } from "vitest";
import type { EventType } from "../api/index.ts";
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

const review: EventType = {
  id: "7c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e04",
  title: "Разбор кода",
  description: "",
  durationMinutes: 90,
  createdAt: "2026-12-10T12:00:00.000Z",
  archived: false,
};

const loadError = "Не удалось загрузить данные. Проверьте подключение и попробуйте ещё раз.";

describe("Каталог типов встреч", () => {
  test("показывает типы встреч карточками-ссылками в порядке API", async () => {
    server.use(http.get("/api/event-types", () => HttpResponse.json([intro, review])));

    renderAppAt("/book");

    expect(
      page().getByRole("heading", { level: 1, name: "Выберите тип встречи" }),
    ).toBeInTheDocument();
    expect(
      page().getByText("Все время — по Москве. Запись открыта на 14 дней вперёд"),
    ).toBeInTheDocument();
    expect(document.title).toBe("Выберите тип встречи — Календарь звонков");

    const cards = await page().findAllByRole("link", { name: /Знакомство|Разбор кода/ });
    expect(cards).toHaveLength(2);

    const [first, second] = cards;
    expect(first).toHaveAttribute("href", `/book/${intro.id}`);
    expect(within(first).getByText("Знакомство")).toBeInTheDocument();
    expect(within(first).getByText(intro.description)).toBeInTheDocument();
    expect(within(first).getByText("30 мин")).toBeInTheDocument();

    expect(second).toHaveAttribute("href", `/book/${review.id}`);
    expect(within(second).getByText("Разбор кода")).toBeInTheDocument();
    expect(within(second).getByText("1 ч 30 мин")).toBeInTheDocument();
  });

  test("пустой каталог предлагает заглянуть позже и вернуться на главную", async () => {
    server.use(http.get("/api/event-types", () => HttpResponse.json([])));

    const { user } = renderAppAt("/book");

    expect(
      await page().findByText("Пока нет доступных типов встреч. Загляните позже."),
    ).toBeInTheDocument();

    await user.click(page().getByRole("link", { name: "На главную" }));

    expect(
      page().getByRole("heading", { level: 1, name: "Календарь звонков" }),
    ).toBeInTheDocument();
  });

  test("при ошибке сервера предлагает повторить и после успеха показывает типы", async () => {
    let failing = true;
    server.use(
      http.get("/api/event-types", () =>
        failing
          ? HttpResponse.json({ message: "boom" }, { status: 500 })
          : HttpResponse.json([intro]),
      ),
    );

    const { user } = renderAppAt("/book");

    const alert = await page().findByRole("alert");
    expect(alert).toHaveTextContent(loadError);

    failing = false;
    await user.click(within(alert).getByRole("button", { name: "Повторить" }));

    expect(await page().findByRole("link", { name: /Знакомство/ })).toBeInTheDocument();
    expect(page().queryByRole("alert")).not.toBeInTheDocument();
  });

  test("при ошибке сети показывает ту же ошибку загрузки", async () => {
    server.use(http.get("/api/event-types", () => HttpResponse.error()));

    renderAppAt("/book");

    expect(await page().findByRole("alert")).toHaveTextContent(loadError);
    expect(page().getByRole("button", { name: "Повторить" })).toBeInTheDocument();
  });
});
