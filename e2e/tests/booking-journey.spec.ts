import { expect, test } from "@playwright/test";
import { appNow } from "../playwright.config.ts";

// Proves that the real frontend, the generated SDK, the proxy and the real backend work together.
// The rules themselves are covered by API and component tests: this scenario does not recheck them.
// The archive step is a deliberate exception to ADR-0003 (see the amendment there).
test("владелец создаёт тип, гость записывается, владелец снимает тип с записи", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date(appNow));
  const title = "Сквозной звонок";
  const otherTitle = "Соседний звонок";

  // The owner creates an event type in the admin.
  await page.goto("/admin");
  const types = page.getByRole("region", { name: "Типы встреч" });
  await types.getByRole("button", { name: "Создать тип встречи" }).click();
  const dialog = page.getByRole("dialog", { name: "Создать тип встречи" });
  await dialog.getByRole("textbox", { name: "Название" }).fill(title);
  await dialog.getByRole("textbox", { name: "Длительность, мин" }).fill("30");
  await dialog.getByRole("button", { name: "Создать" }).click();
  await expect(types.getByRole("link", { name: title })).toBeVisible();
  // A second type that stays on offer, for the neighbouring booking at the end.
  await types.getByRole("button", { name: "Создать тип встречи" }).click();
  await dialog.getByRole("textbox", { name: "Название" }).fill(otherTitle);
  await dialog.getByRole("textbox", { name: "Длительность, мин" }).fill("15");
  await dialog.getByRole("button", { name: "Создать" }).click();
  await expect(types.getByRole("link", { name: otherTitle })).toBeVisible();

  // The guest finds it in the catalog and books Monday 10:00.
  await page.getByRole("navigation").getByRole("link", { name: "Записаться" }).click();
  await page.getByRole("link", { name: new RegExp(title) }).click();
  const slots = page.getByRole("region", { name: "понедельник, 14 декабря" });
  await slots.getByRole("button", { name: "10:00" }).click();
  await page.getByRole("button", { name: "Продолжить" }).click();
  await page.getByRole("textbox", { name: "Имя" }).fill("Гость Сквозной");
  await page.getByRole("textbox", { name: "Email" }).fill("guest@example.com");
  await page.getByRole("textbox", { name: "Заметка" }).fill("Проверка сквозного сценария");
  await page.getByRole("button", { name: "Забронировать" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Вы записаны" })).toBeVisible();

  // The owner sees the booking among the upcoming ones.
  await page.getByRole("navigation").getByRole("link", { name: "Админка" }).click();
  const bookings = page.getByRole("region", { name: "Предстоящие бронирования" });
  const row = bookings.getByRole("row", { name: /Гость Сквозной/ });
  await expect(row).toContainText("пн, 14 дек, 10:00–10:30");
  await expect(row).toContainText(title);
  await expect(row.getByRole("link", { name: "guest@example.com" })).toHaveAttribute(
    "href",
    "mailto:guest@example.com",
  );
  await expect(row).toContainText("Проверка сквозного сценария");

  // The owner takes the first type off sale: its booking stays, with the real title.
  await types.getByRole("button", { name: `Снять с записи: ${title}` }).click();
  await expect(types.getByRole("row", { name: new RegExp(title) })).toContainText("В архиве");
  await expect(row).toContainText(title);

  // The archived type is gone from the guest catalog; an ordinary booking of the other type works.
  await page.getByRole("navigation").getByRole("link", { name: "Записаться" }).click();
  await expect(page.getByRole("link", { name: new RegExp(otherTitle) })).toBeVisible();
  await expect(page.getByRole("link", { name: new RegExp(title) })).toHaveCount(0);
  await page.getByRole("link", { name: new RegExp(otherTitle) }).click();
  await page
    .getByRole("region", { name: "понедельник, 14 декабря" })
    .getByRole("button", { name: "11:00" })
    .click();
  await page.getByRole("button", { name: "Продолжить" }).click();
  await page.getByRole("textbox", { name: "Имя" }).fill("Гость Соседний");
  await page.getByRole("textbox", { name: "Email" }).fill("neighbour@example.com");
  await page.getByRole("button", { name: "Забронировать" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Вы записаны" })).toBeVisible();
});
