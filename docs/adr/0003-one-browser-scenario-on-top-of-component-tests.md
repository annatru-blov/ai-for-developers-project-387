# Один браузерный сценарий поверх компонентных тестов

Правила бронирования проверяем тестами API на Vitest через `app.inject()`, экраны фронтенда проверяем компонентными тестами на Vitest и Testing Library в jsdom, API в них подменяет MSW. Поверх них есть ровно один сквозной сценарий на Playwright (только Chromium) с настоящими Fastify и Vite. Он начинается с создания типа встречи в Админке, проходит путь гостя до подтверждения бронирования и заканчивается в Админке, где видно новое бронирование. Сценарий доказывает только то, что части собраны вместе: правила и состояния экранов в нём не перепроверяем, потому что каждый браузерный тест добавляет время прогона и хрупкость.

## Considered Options

- **Только компонентные тесты, без браузера** (прежнее решение). Отказались: ни один тест не проверял, что настоящий фронтенд через прокси и сгенерированный SDK работает с настоящим сервером.
- **Несколько сценариев в браузере, в том числе 409 и ошибки.** Отказались: эти случаи дешевле и надёжнее проверять в тестах API и компонентных тестах.

## Consequences

`buildApp()` принимает часы и хранилище. Тестовый сервер читает фиксированное «сейчас» из `APP_NOW`, а браузеру то же время задаёт `page.clock`. Сценарий запускается на свежем сервере с одним воркером, поэтому эндпоинт сброса состояния не нужен.

## Amendment: the archive step (issue #5, spec #7)

The owner approved one deliberate exception ([comment in #5](https://github.com/annatru-blov/ai-for-developers-project-387/issues/5#issuecomment-7769906245)). The scenario is still one, but it now continues past the booking: the owner takes the event type off sale («Снять с записи»), the archived type is gone from the guest catalog while its booking stays in the Админка with the real title, and a guest still books another event type as usual. Nothing else about the rule changes: the archive rules (the error code, idempotence, return from the archive, the message for the guest) stay in API and component tests, and any further browser steps need a new decision.
