import {
  Anchor,
  Badge,
  Card,
  Container,
  SimpleGrid,
  Skeleton,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import { useDocumentTitle } from "@mantine/hooks";
import { Link } from "react-router";
import type { EventType } from "../api/index.ts";
import { LoadErrorAlert } from "../components/LoadErrorAlert.tsx";
import { formatDuration } from "../format.ts";
import { loadEventTypes } from "../load-api.ts";
import { useLoad } from "../useLoad.ts";

const grid = { base: 1, sm: 2, md: 3 };

/** Каталог типов встреч: the guest picks an event type to book. */
export function CatalogPage() {
  useDocumentTitle("Выберите тип встречи — Календарь звонков");
  const eventTypes = useLoad(loadEventTypes);

  return (
    <Container size="lg" py="xl">
      <Stack gap="xl">
        <Stack gap="xs">
          <Title order={1}>Выберите тип встречи</Title>
          <Text c="dimmed">Все время — по Москве. Запись открыта на 14 дней вперёд</Text>
        </Stack>

        {eventTypes.status === "loading" && (
          <SimpleGrid cols={grid}>
            {[1, 2, 3].map((n) => (
              <Skeleton key={n} height={140} radius="md" />
            ))}
          </SimpleGrid>
        )}

        {eventTypes.status === "error" && <LoadErrorAlert onRetry={eventTypes.retry} />}

        {eventTypes.status === "success" &&
          (eventTypes.data.length === 0 ? (
            <Stack gap="md" align="flex-start">
              <Text>Пока нет доступных типов встреч. Загляните позже.</Text>
              <Anchor component={Link} to="/">
                На главную
              </Anchor>
            </Stack>
          ) : (
            <SimpleGrid cols={grid}>
              {eventTypes.data.map((eventType) => (
                <EventTypeCard key={eventType.id} eventType={eventType} />
              ))}
            </SimpleGrid>
          ))}
      </Stack>
    </Container>
  );
}

function EventTypeCard({ eventType }: { eventType: EventType }) {
  return (
    <Card
      component={Link}
      to={`/book/${eventType.id}`}
      withBorder
      radius="md"
      padding="lg"
      shadow="xs"
    >
      <Stack gap="sm" align="flex-start">
        <Text fw={600} size="lg">
          {eventType.title}
        </Text>
        {eventType.description !== "" && (
          <Text c="dimmed" size="sm" lineClamp={3}>
            {eventType.description}
          </Text>
        )}
        <Badge variant="light" color="orange">
          {formatDuration(eventType.durationMinutes)}
        </Badge>
      </Stack>
    </Card>
  );
}
