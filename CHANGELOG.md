# Changelog

## [0.2.0](https://github.com/annatru-blov/ai-for-developers-project-387/compare/v0.1.0...v0.2.0) (2026-12-17)


### Features

* archive an event type ([#8](https://github.com/annatru-blov/ai-for-developers-project-387/issues/8)) ([6bdfed9](https://github.com/annatru-blov/ai-for-developers-project-387/commit/6bdfed98c14b510b1467db77569b70c5ced48ab0))
* archive control in the admin ([#8](https://github.com/annatru-blov/ai-for-developers-project-387/issues/8)) ([e14c457](https://github.com/annatru-blov/ai-for-developers-project-387/commit/e14c4571f28abd9bf31e3df798af812336fefd8b))
* refuse and explain bookings of an archived type ([#9](https://github.com/annatru-blov/ai-for-developers-project-387/issues/9)) ([94ae437](https://github.com/annatru-blov/ai-for-developers-project-387/commit/94ae4371dece6e74a665ec0fe6af4403324fd798))
* архивный тип встречи ([#7](https://github.com/annatru-blov/ai-for-developers-project-387/issues/7)) ([f121c49](https://github.com/annatru-blov/ai-for-developers-project-387/commit/f121c49fec7f85f26969f7b3ee00aa814ca85a38))


### Bug Fixes

* **ci:** count line-comment agent runs in the PR run budget ([444c6a0](https://github.com/annatru-blov/ai-for-developers-project-387/commit/444c6a0cd9260bc75a6d5c54d4239a3f2400d967))
* **ci:** count line-comment agent runs in the PR run budget ([504766b](https://github.com/annatru-blov/ai-for-developers-project-387/commit/504766bab8b4e617d3d2a4b246232c7ea9bc4174))
* **ci:** keep the audit agent away from secret files and pipes ([df8f599](https://github.com/annatru-blov/ai-for-developers-project-387/commit/df8f599d0b7a4f562d83fd946321de12533ff62c))
* **ci:** keep the PR number in the agent run title ([152c93f](https://github.com/annatru-blov/ai-for-developers-project-387/commit/152c93fe5ae78625fdb36ac4efd4f3f099d3dc52))
* **ci:** keep the PR number in the agent run title ([12776bc](https://github.com/annatru-blov/ai-for-developers-project-387/commit/12776bc1956fb0f37d70ff54de4369cfaad3f94e))
* **ci:** leave the audit agent only Read among file tools ([41cf95e](https://github.com/annatru-blov/ai-for-developers-project-387/commit/41cf95e3cb8f82f75e8f5f5bf173c3afe3798f54))
* **ci:** let the audit agent create issues without # headings or backticks ([93720fd](https://github.com/annatru-blov/ai-for-developers-project-387/commit/93720fd393fdb50f3e8639e643496455cbebae12))
* **ci:** let the audit agent create issues without # headings or backticks ([d78ff3f](https://github.com/annatru-blov/ai-for-developers-project-387/commit/d78ff3f4392d5830e503be3ba6276200baebb9e1))
* **ci:** run the reviewer from the base branch, not from the PR ([1f59dde](https://github.com/annatru-blov/ai-for-developers-project-387/commit/1f59ddee42264db0aea481498c11205144f97403))
* **ci:** set the audit report folder in a step so GitHub accepts audit.yml ([2af0d06](https://github.com/annatru-blov/ai-for-developers-project-387/commit/2af0d0683a48162d884f175c83e7c60b10e9e820))
* declare ValidationError for listEventTypes in the contract ([#7](https://github.com/annatru-blov/ai-for-developers-project-387/issues/7)) ([d1e3ea4](https://github.com/annatru-blov/ai-for-developers-project-387/commit/d1e3ea4a7f6a0b7c8e80bf0fe46319f13d9fb875))
* reject an invalid includeArchived with validation_error ([#9](https://github.com/annatru-blov/ai-for-developers-project-387/issues/9)) ([a34185f](https://github.com/annatru-blov/ai-for-developers-project-387/commit/a34185fd4e1b145463d0bd1d4c929dd61cfe6b09))
* start a user-only skill only when the comment asks for it ([e5daf1a](https://github.com/annatru-blov/ai-for-developers-project-387/commit/e5daf1a02adb43552b49d091a112be1d45d042c0))
* start a user-only skill only when the comment asks for it ([0f93e60](https://github.com/annatru-blov/ai-for-developers-project-387/commit/0f93e60ab7e4710ebe4a026cd5e4a71a01be4bda))

## 0.1.0 (2026-12-15)


### Features

* add TypeSpec contract and generate OpenAPI, SDK and backend types ([#19](https://github.com/annatru-blov/ai-for-developers-project-386/issues/19)) ([6c21803](https://github.com/annatru-blov/ai-for-developers-project-386/commit/6c21803f3be958661f495f96187843e5cacafd23))
* **backend:** book a slot with POST /bookings ([#23](https://github.com/annatru-blov/ai-for-developers-project-386/issues/23)) ([b12cec1](https://github.com/annatru-blov/ai-for-developers-project-386/commit/b12cec16a835506cd0e0d72ad48cdf1dfa1d8d05))
* **backend:** compute the slot calendar with GET /event-types/{id}/slots ([#22](https://github.com/annatru-blov/ai-for-developers-project-386/issues/22)) ([4b15626](https://github.com/annatru-blov/ai-for-developers-project-386/commit/4b15626fb9162c89ebf3e714546ffcea46fbd00b))
* **backend:** create event types with POST /event-types ([#20](https://github.com/annatru-blov/ai-for-developers-project-386/issues/20)) ([9879320](https://github.com/annatru-blov/ai-for-developers-project-386/commit/9879320bf68c5656c5b57fdd5a955921b3a08895))
* **backend:** list event types from an injectable in-memory store ([#19](https://github.com/annatru-blov/ai-for-developers-project-386/issues/19)) ([b163ea3](https://github.com/annatru-blov/ai-for-developers-project-386/commit/b163ea36b2355205a4fdd28f980a8200ffc79426))
* **backend:** list upcoming bookings ([#24](https://github.com/annatru-blov/ai-for-developers-project-386/issues/24)) ([b8d2b7d](https://github.com/annatru-blov/ai-for-developers-project-386/commit/b8d2b7dfb05855511f3bf453549cb414885fc085))
* **backend:** return an event type with GET /event-types/{id} ([#22](https://github.com/annatru-blov/ai-for-developers-project-386/issues/22)) ([11363d9](https://github.com/annatru-blov/ai-for-developers-project-386/commit/11363d9923f24664580ff6c5466972856d8786bc))
* **backend:** take a fixed current time from APP_NOW ([#24](https://github.com/annatru-blov/ai-for-developers-project-386/issues/24)) ([0dd052c](https://github.com/annatru-blov/ai-for-developers-project-386/commit/0dd052c1150456a902cc906fd271273bcecf2322))
* **frontend:** book a slot from the slot calendar ([#23](https://github.com/annatru-blov/ai-for-developers-project-386/issues/23)) ([c602530](https://github.com/annatru-blov/ai-for-developers-project-386/commit/c602530fdae926076c4d76692c312e83a920fa57))
* **frontend:** list and create event types in the admin ([#20](https://github.com/annatru-blov/ai-for-developers-project-386/issues/20)) ([2403ff9](https://github.com/annatru-blov/ai-for-developers-project-386/commit/2403ff9f28bc1dd923eafa9a781ed80da2561bab))
* **frontend:** show the event type catalog from GET /event-types ([#19](https://github.com/annatru-blov/ai-for-developers-project-386/issues/19)) ([c4f07b0](https://github.com/annatru-blov/ai-for-developers-project-386/commit/c4f07b073cb071d968723bafd0aaec41aeae44cb))
* **frontend:** show the slot calendar at /book/:eventTypeId ([#22](https://github.com/annatru-blov/ai-for-developers-project-386/issues/22)) ([2714245](https://github.com/annatru-blov/ai-for-developers-project-386/commit/271424519121bc3cb66cc8c3bdad44a2028d1444))
* **frontend:** show upcoming bookings in the admin ([#24](https://github.com/annatru-blov/ai-for-developers-project-386/issues/24)) ([508a5bc](https://github.com/annatru-blov/ai-for-developers-project-386/commit/508a5bcd6d1379c58dc0fde82ad0cf55ed868480))
* **frontend:** take the API proxy target from API_TARGET ([#24](https://github.com/annatru-blov/ai-for-developers-project-386/issues/24)) ([96e231d](https://github.com/annatru-blov/ai-for-developers-project-386/commit/96e231dea757f5d1a8856319881fee12ff6b9b8b))
* календарь звонков по спецификации ([aedcabd](https://github.com/annatru-blov/ai-for-developers-project-386/commit/aedcabdcb11fa0978bafa628aff86b5602a7129b))


### Bug Fixes

* answer validation errors in developer-facing English ([#20](https://github.com/annatru-blov/ai-for-developers-project-386/issues/20)) ([edaf56e](https://github.com/annatru-blov/ai-for-developers-project-386/commit/edaf56e3976c7a9829004da8fb6dab2db832c7d7))
* **backend:** end working hours at 18:00 Moscow time ([#22](https://github.com/annatru-blov/ai-for-developers-project-386/issues/22)) ([5c1bac4](https://github.com/annatru-blov/ai-for-developers-project-386/commit/5c1bac42b3d19f9c940449a7bdcf504e22a1ad90))
