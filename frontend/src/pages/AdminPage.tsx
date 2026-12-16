import {
  Anchor,
  Badge,
  Button,
  Container,
  Group,
  Paper,
  Skeleton,
  Stack,
  Table,
  Text,
  Title,
} from "@mantine/core";
import { useDocumentTitle } from "@mantine/hooks";
import { notifications } from "@mantine/notifications";
import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router";
import {
  archiveEventType,
  type Booking,
  type EventType,
  listUpcomingBookings,
  unarchiveEventType,
} from "../api/index.ts";
import { CreateEventTypeModal } from "../components/CreateEventTypeModal.tsx";
import { LoadErrorAlert } from "../components/LoadErrorAlert.tsx";
import { formatDuration, formatShortSlot } from "../format.ts";
import { loadAllEventTypes, unwrap } from "../load-api.ts";
import { useLoad } from "../useLoad.ts";

type UpcomingBooking = Booking & {
  /** Under way when the list was loaded. Computed once: there is no timer. */
  ongoing: boolean;
};

async function loadUpcomingBookings(): Promise<UpcomingBooking[]> {
  const data = await unwrap(listUpcomingBookings(), Array.isArray);
  const now = Date.now();
  return data.map((booking) => ({ ...booking, ongoing: Date.parse(booking.startsAt) <= now }));
}

/** Админка: upcoming bookings on top, event types below. */
export function AdminPage() {
  useDocumentTitle("Админка — Календарь звонков");

  return (
    <Container size="lg" py="xl">
      <Stack gap="xl">
        <Title order={1}>Админка</Title>
        <UpcomingBookingsSection />
        <EventTypesSection />
      </Stack>
    </Container>
  );
}

/**
 * Needs both the bookings and the event types (for the type titles). Each request fails and is
 * retried on its own; the section shows one alert for either.
 */
function UpcomingBookingsSection() {
  const headingId = useId();
  const bookings = useLoad(loadUpcomingBookings);
  const eventTypes = useLoad(loadAllEventTypes);

  const failed = bookings.status === "error" || eventTypes.status === "error";
  const loading = !failed && (bookings.status === "loading" || eventTypes.status === "loading");

  function retryFailed() {
    if (bookings.status === "error") bookings.retry();
    if (eventTypes.status === "error") eventTypes.retry();
  }

  function refresh() {
    bookings.refresh();
    eventTypes.refresh();
  }

  return (
    <Stack component="section" gap="md" aria-labelledby={headingId}>
      <Group justify="space-between">
        <Title order={2} id={headingId}>
          Предстоящие бронирования
        </Title>
        {!loading && !failed && (
          <Button
            variant="default"
            onClick={refresh}
            loading={bookings.refreshing || eventTypes.refreshing}
          >
            Обновить
          </Button>
        )}
      </Group>

      {loading && (
        <Stack gap="xs">
          {[1, 2, 3].map((n) => (
            <Skeleton key={n} height={36} radius="sm" />
          ))}
        </Stack>
      )}

      {failed && <LoadErrorAlert onRetry={retryFailed} />}

      {bookings.status === "success" &&
        eventTypes.status === "success" &&
        (bookings.data.length === 0 ? (
          <Paper withBorder radius="md" p="xl">
            <Stack gap="xs" align="center">
              <Text>Предстоящих бронирований нет</Text>
              <Anchor component={Link} to="/book">
                Открыть каталог типов встреч
              </Anchor>
            </Stack>
          </Paper>
        ) : (
          <BookingsTable bookings={bookings.data} eventTypes={eventTypes.data} />
        ))}
    </Stack>
  );
}

function BookingsTable({
  bookings,
  eventTypes,
}: {
  bookings: UpcomingBooking[];
  eventTypes: EventType[];
}) {
  const titles = new Map(eventTypes.map((eventType) => [eventType.id, eventType.title]));

  return (
    <Table.ScrollContainer minWidth={760}>
      <Table highlightOnHover verticalSpacing="sm">
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Дата и время</Table.Th>
            <Table.Th>Тип встречи</Table.Th>
            <Table.Th>Имя</Table.Th>
            <Table.Th>Email</Table.Th>
            <Table.Th>Заметка</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {bookings.map((booking) => (
            <Table.Tr key={booking.id}>
              <Table.Td style={{ whiteSpace: "nowrap" }}>
                <Stack gap={4} align="flex-start">
                  <Text size="sm">{formatShortSlot(booking.startsAt, booking.endsAt)}</Text>
                  {booking.ongoing && (
                    <Badge color="green" variant="light">
                      Идёт сейчас
                    </Badge>
                  )}
                </Stack>
              </Table.Td>
              <Table.Td>{titles.get(booking.eventTypeId) ?? "—"}</Table.Td>
              <Table.Td>{booking.guestName}</Table.Td>
              <Table.Td>
                <Anchor href={`mailto:${booking.guestEmail}`} size="sm">
                  {booking.guestEmail}
                </Anchor>
              </Table.Td>
              <Table.Td>
                <Text size="sm" style={{ whiteSpace: "pre-wrap" }}>
                  {booking.note === "" ? "—" : booking.note}
                </Text>
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Table.ScrollContainer>
  );
}

function EventTypesSection() {
  const headingId = useId();
  const loaded = useLoad(loadAllEventTypes);
  // Types created on this page, newest first: they join the loaded list without a reload.
  const [created, setCreated] = useState<EventType[]>([]);
  // Archive state changed on this page, by event type id: it wins over the loaded list.
  const [changed, setChanged] = useState<Map<string, EventType>>(new Map());
  const [modalOpened, setModalOpened] = useState(false);
  const [focusCreateButton, setFocusCreateButton] = useState(false);
  const createButton = useRef<HTMLButtonElement>(null);

  const eventTypes =
    loaded.status === "success"
      ? [...created, ...[...loaded.data].sort(byCreatedAt).reverse()].map(
          (eventType) => changed.get(eventType.id) ?? eventType,
        )
      : undefined;
  const isEmpty = eventTypes?.length === 0;

  // After a 201 the empty state (and its button) may be gone, so focus goes to the header button.
  useEffect(() => {
    if (focusCreateButton && !modalOpened) {
      createButton.current?.focus();
      setFocusCreateButton(false);
    }
  }, [focusCreateButton, modalOpened]);

  function handleCreated(eventType: EventType) {
    setCreated((list) => [eventType, ...list]);
    setModalOpened(false);
    setFocusCreateButton(true);
    notifications.show({ message: "Тип встречи создан", color: "green" });
  }

  function handleChanged(eventType: EventType) {
    setChanged((map) => new Map(map).set(eventType.id, eventType));
  }

  const openModal = () => setModalOpened(true);

  return (
    <Stack component="section" gap="md" aria-labelledby={headingId}>
      <Group justify="space-between">
        <Title order={2} id={headingId}>
          Типы встреч
        </Title>
        {loaded.status !== "loading" && !isEmpty && (
          <Button ref={createButton} onClick={openModal}>
            Создать тип встречи
          </Button>
        )}
      </Group>

      {loaded.status === "loading" && (
        <Stack gap="xs">
          {[1, 2, 3].map((n) => (
            <Skeleton key={n} height={36} radius="sm" />
          ))}
        </Stack>
      )}

      {loaded.status === "error" && <LoadErrorAlert onRetry={loaded.retry} />}

      {isEmpty && (
        <Paper withBorder radius="md" p="xl">
          <Stack gap="md" align="center">
            <Text>Типов встреч пока нет</Text>
            <Button onClick={openModal}>Создать тип встречи</Button>
          </Stack>
        </Paper>
      )}

      {eventTypes && eventTypes.length > 0 && (
        <EventTypesTable eventTypes={eventTypes} onChanged={handleChanged} />
      )}

      <CreateEventTypeModal
        opened={modalOpened}
        onClose={() => setModalOpened(false)}
        onCreated={handleCreated}
      />
    </Stack>
  );
}

function byCreatedAt(a: EventType, b: EventType) {
  return Date.parse(a.createdAt) - Date.parse(b.createdAt);
}

function EventTypesTable({
  eventTypes,
  onChanged,
}: {
  eventTypes: EventType[];
  onChanged: (eventType: EventType) => void;
}) {
  return (
    <Table.ScrollContainer minWidth={560}>
      <Table highlightOnHover>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Название</Table.Th>
            <Table.Th>Длительность</Table.Th>
            <Table.Th>Описание</Table.Th>
            <Table.Th>Запись</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {eventTypes.map((eventType) => (
            <Table.Tr key={eventType.id}>
              <Table.Td>
                <Anchor component={Link} to={`/book/${eventType.id}`}>
                  {eventType.title}
                </Anchor>
              </Table.Td>
              <Table.Td style={{ whiteSpace: "nowrap" }}>
                {formatDuration(eventType.durationMinutes)}
              </Table.Td>
              <Table.Td maw={0} w="50%">
                <Text size="sm" c="dimmed" truncate="end" title={eventType.description}>
                  {eventType.description}
                </Text>
              </Table.Td>
              <Table.Td style={{ whiteSpace: "nowrap" }}>
                <ArchiveControl eventType={eventType} onChanged={onChanged} />
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </Table.ScrollContainer>
  );
}

/** «В архиве» and «Вернуть» for an archived type, «Снять с записи» for the others. */
function ArchiveControl({
  eventType,
  onChanged,
}: {
  eventType: EventType;
  onChanged: (eventType: EventType) => void;
}) {
  const [busy, setBusy] = useState(false);
  const label = eventType.archived ? "Вернуть" : "Снять с записи";

  async function toggle() {
    setBusy(true);
    try {
      const call = eventType.archived ? unarchiveEventType : archiveEventType;
      onChanged(await unwrap(call({ path: { id: eventType.id } })));
    } catch {
      notifications.show({
        message: "Не удалось изменить тип встречи. Попробуйте ещё раз.",
        color: "red",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Group gap="xs" wrap="nowrap">
      {eventType.archived && (
        <Badge color="gray" variant="light">
          В архиве
        </Badge>
      )}
      <Button
        variant="default"
        size="xs"
        loading={busy}
        onClick={toggle}
        aria-label={`${label}: ${eventType.title}`}
      >
        {label}
      </Button>
    </Group>
  );
}
