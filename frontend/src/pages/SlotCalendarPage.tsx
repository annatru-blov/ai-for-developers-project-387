import "dayjs/locale/ru";
import {
  Alert,
  Anchor,
  Box,
  Button,
  Container,
  Group,
  Paper,
  SimpleGrid,
  Skeleton,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import { DatePicker, DatesProvider } from "@mantine/dates";
import { useDocumentTitle, useMediaQuery } from "@mantine/hooks";
import { type ReactNode, useCallback, useEffect, useId, useRef, useState } from "react";
import { Link, useParams } from "react-router";
import {
  type Booking,
  type EventType,
  getEventType,
  getSlotCalendar,
  type Slot,
  type SlotCalendar,
  type SlotDay,
} from "../api/index.ts";
import {
  BookingForm,
  type BookingValues,
  emptyBookingValues,
  type SlotGone,
} from "../components/BookingForm.tsx";
import { LoadErrorAlert } from "../components/LoadErrorAlert.tsx";
import { formatDay, formatDuration, formatSlot, formatTime, ownerTimeZone } from "../format.ts";
import { unwrap } from "../load-api.ts";
import { type Load, useLoad } from "../useLoad.ts";

type EventTypeResult = { found: true; eventType: EventType } | { found: false };

async function loadEventType(id: string): Promise<EventTypeResult> {
  const result = await getEventType({ path: { id } });
  if (result.response?.status === 404 && result.error?.code === "event_type_not_found") {
    return { found: false };
  }
  return { found: true, eventType: await unwrap(result) };
}

/** The calendar, or null when the event type has been archived. */
async function loadSlotCalendar(id: string): Promise<SlotCalendar | null> {
  const result = await getSlotCalendar({ path: { id } });
  if (result.response?.status === 409 && result.error?.code === "event_type_archived") return null;
  return unwrap(result, (calendar) => Array.isArray(calendar.days));
}

const hasFreeSlots = (day: SlotDay) => day.slots.some((slot) => slot.status === "free");

/** Mantine `md`: below it the three columns stack. */
const wideScreen = "(min-width: 62em)";
const columnBorder = { borderColor: "var(--mantine-color-gray-2)" };

const slotGoneMessages: Record<SlotGone, string> = {
  slot_taken: "Это время только что заняли. Выберите другое.",
  slot_passed: "Это время уже прошло. Выберите другое.",
  slot_not_offered: "Это время больше недоступно. Выберите другое.",
};

/** The guest's choice in the calendar: the day shown and the chosen start on it. */
type Choice = { date?: string; start: string | null };

/**
 * Календарь слотов: the guest picks a date of the booking window and a free slot, fills in the
 * booking form in place of columns 2–3 and gets the booking confirmation, all on one URL.
 */
export function SlotCalendarPage() {
  const { eventTypeId = "" } = useParams();
  const eventType = useLoad(useCallback(() => loadEventType(eventTypeId), [eventTypeId]));
  const calendarLoad = useLoad(useCallback(() => loadSlotCalendar(eventTypeId), [eventTypeId]));

  const [choice, setChoice] = useState<Choice>({ start: null });
  const [formOpen, setFormOpen] = useState(false);
  const [values, setValues] = useState<BookingValues>(emptyBookingValues);
  const [slotGone, setSlotGone] = useState<SlotGone | null>(null);
  const [focusChosen, setFocusChosen] = useState(false);
  const [booking, setBooking] = useState<Booking | null>(null);
  const [goneOnSubmit, setGoneOnSubmit] = useState(false);
  const [archivedOnSubmit, setArchivedOnSubmit] = useState(false);

  const found =
    eventType.status === "success" && eventType.data.found ? eventType.data.eventType : undefined;
  const notFound = goneOnSubmit || (eventType.status === "success" && !eventType.data.found);

  const archived =
    archivedOnSubmit ||
    found?.archived === true ||
    (calendarLoad.status === "success" && calendarLoad.data === null);

  useDocumentTitle(
    archived
      ? "Тип встречи больше не проводится — Календарь звонков"
      : notFound
        ? "Тип встречи не найден — Календарь звонков"
        : booking !== null
          ? "Вы записаны — Календарь звонков"
          : found !== undefined
            ? `${found.title} — Календарь звонков`
            : "Календарь звонков",
  );

  if (archived) return <EventTypeArchived />;
  if (notFound) return <EventTypeNotFound />;
  // An archived type (calendar null) returned above.
  const calendar = calendarLoad as Load<SlotCalendar>;
  if (booking !== null && found !== undefined) {
    return <BookingConfirmation booking={booking} eventType={found} />;
  }

  const chosenSlot =
    formOpen && calendar.status === "success"
      ? calendar.data.days
          .find((day) => day.date === choice.date)
          ?.slots.find((slot) => slot.startsAt === choice.start)
      : undefined;

  const backToCalendar = () => {
    setFormOpen(false);
    setFocusChosen(true);
  };

  const returnAfterSlotGone = (reason: SlotGone) => {
    setFormOpen(false);
    setChoice((current) => ({ ...current, start: null }));
    setSlotGone(reason);
    calendar.retry();
  };

  const slotGoneAlert = slotGone !== null && (
    <SlotGoneAlert key={slotGone}>{slotGoneMessages[slotGone]}</SlotGoneAlert>
  );

  return (
    <Container size="lg" py="xl">
      {eventType.status === "error" ? (
        <LoadErrorAlert onRetry={eventType.retry} />
      ) : (
        <Paper withBorder radius="lg">
          <SimpleGrid cols={{ base: 1, md: 3 }} spacing={0} verticalSpacing={0}>
            <Column>
              {found !== undefined ? (
                <EventTypeInfo
                  eventType={found}
                  chosenSlot={chosenSlot}
                  timeZone={calendar.status === "success" ? calendar.data.timeZone : ownerTimeZone}
                />
              ) : (
                <InfoSkeleton />
              )}
            </Column>
            {found !== undefined && chosenSlot !== undefined ? (
              <FormColumn>
                <BookingForm
                  eventTypeId={found.id}
                  slot={chosenSlot}
                  values={values}
                  onChange={setValues}
                  onBack={backToCalendar}
                  onBooked={setBooking}
                  onSlotGone={returnAfterSlotGone}
                  onEventTypeNotFound={() => setGoneOnSubmit(true)}
                  onEventTypeArchived={() => setArchivedOnSubmit(true)}
                />
              </FormColumn>
            ) : calendar.status === "success" && eventType.status === "success" ? (
              <DayAndSlots
                calendar={calendar.data}
                choice={choice}
                onChoose={(next) => {
                  setChoice(next);
                  setFocusChosen(false);
                }}
                onContinue={(date) => {
                  setChoice((current) => ({ ...current, date }));
                  setSlotGone(null);
                  setFormOpen(true);
                }}
                focusChosen={focusChosen}
                notice={slotGoneAlert}
              />
            ) : (
              <>
                <Column>{calendar.status !== "error" && <Skeleton height={280} />}</Column>
                <Column last>
                  {slotGoneAlert}
                  {calendar.status === "error" ? (
                    <LoadErrorAlert onRetry={calendar.retry} />
                  ) : (
                    <SlotsSkeleton />
                  )}
                </Column>
              </>
            )}
          </SimpleGrid>
        </Paper>
      )}
    </Container>
  );
}

/** One of the three columns: a divider on the right from `md`, below the column under it. */
function Column({ children, last = false }: { children: ReactNode; last?: boolean }) {
  const wide = useMediaQuery(wideScreen);
  return (
    <Box
      p="lg"
      miw={0}
      style={{
        ...columnBorder,
        borderStyle: "solid",
        borderWidth: 0,
        ...(last ? {} : wide ? { borderRightWidth: 1 } : { borderBottomWidth: 1 }),
      }}
    >
      {children}
    </Box>
  );
}

/** Columns 2 and 3 together, for the booking form. */
function FormColumn({ children }: { children: ReactNode }) {
  const wide = useMediaQuery(wideScreen);
  return (
    <Box p="lg" miw={0} style={wide ? { gridColumn: "span 2" } : undefined}>
      {children}
    </Box>
  );
}

/** The message after the chosen slot was lost; it takes focus when it appears. */
function SlotGoneAlert({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <Alert ref={ref} color="red" variant="light" role="alert" tabIndex={-1} mb="sm">
      {children}
    </Alert>
  );
}

function EventTypeInfo({
  eventType,
  chosenSlot,
  timeZone,
}: {
  eventType: EventType;
  chosenSlot?: Slot;
  /** The zone the slot calendar answered with; the owner's zone until it loads. */
  timeZone: string;
}) {
  return (
    <Stack gap="sm">
      <Title order={1} size="h3">
        {eventType.title}
      </Title>
      <Text fw={500}>{formatDuration(eventType.durationMinutes)}</Text>
      {eventType.description !== "" && (
        <Text c="dimmed" size="sm" style={{ whiteSpace: "pre-line", overflowWrap: "anywhere" }}>
          {eventType.description}
        </Text>
      )}
      {chosenSlot !== undefined && (
        <Text fw={500}>{formatSlot(chosenSlot.startsAt, chosenSlot.endsAt)}</Text>
      )}
      <Text size="sm">{timeZone} (МСК, UTC+3)</Text>
      <Text size="xs" c="dimmed">
        Запись открыта на 14 дней вперёд
      </Text>
    </Stack>
  );
}

function InfoSkeleton() {
  return (
    <Stack gap="sm">
      <Skeleton height={28} width="70%" />
      <Skeleton height={16} width="30%" />
      <Skeleton height={48} />
      <Skeleton height={16} width="60%" />
    </Stack>
  );
}

function SlotsSkeleton() {
  return (
    <Stack gap={6}>
      <Skeleton height={20} width="60%" mb="xs" />
      {[1, 2, 3, 4, 5].map((n) => (
        <Skeleton key={n} height={36} />
      ))}
    </Stack>
  );
}

/** Columns 2 and 3: the mini calendar of the booking window and the free slots of the chosen day. */
function DayAndSlots({
  calendar,
  choice,
  onChoose,
  onContinue,
  focusChosen,
  notice,
}: {
  calendar: SlotCalendar;
  choice: Choice;
  onChoose: (choice: Choice) => void;
  /** «Продолжить» on the chosen start of the given date. */
  onContinue: (date: string) => void;
  /** Focus the chosen time when shown (after «← Назад»). */
  focusChosen: boolean;
  notice: ReactNode;
}) {
  const days = new Map(calendar.days.map((day) => [day.date, day]));
  const firstDate = calendar.days[0]?.date;
  const lastDate = calendar.days.at(-1)?.date;
  const defaultDate = (calendar.days.find(hasFreeSlots) ?? calendar.days[0])?.date;

  const date = choice.date !== undefined && days.has(choice.date) ? choice.date : defaultDate;
  const chosenStart = choice.start;
  const wide = useMediaQuery(wideScreen);
  const slotsRef = useRef<HTMLElement>(null);
  const [scrollToSlots, setScrollToSlots] = useState(false);

  useEffect(() => {
    if (!scrollToSlots) return;
    setScrollToSlots(false);
    slotsRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  }, [scrollToSlots]);

  const pickDate = (picked: string | null) => {
    if (picked === null || !days.has(picked)) return;
    onChoose({ date: picked, start: null });
    if (!wide) setScrollToSlots(true);
  };

  const day = date === undefined ? undefined : days.get(date);

  return (
    <>
      <Column>
        <DatesProvider settings={{ locale: "ru", firstDayOfWeek: 1 }}>
          <DatePicker
            value={date ?? null}
            onChange={pickDate}
            defaultDate={date}
            minDate={firstDate}
            maxDate={lastDate}
            maxLevel="month"
            hideOutsideDates
            allowDeselect={false}
            getDayAriaLabel={(d) => {
              const inWindow = days.get(d);
              return inWindow !== undefined && !hasFreeSlots(inWindow)
                ? `${formatDay(d)}, нет свободного времени`
                : formatDay(d);
            }}
            getDayProps={(d) => {
              const inWindow = days.get(d);
              return inWindow !== undefined && !hasFreeSlots(inWindow)
                ? { style: { textDecoration: "line-through" } }
                : {};
            }}
            mx="auto"
          />
        </DatesProvider>
      </Column>
      <Column last>
        {notice}
        {day !== undefined && (
          <Slots
            ref={slotsRef}
            day={day}
            chosenStart={chosenStart}
            onChoose={(start) => onChoose({ date: day.date, start })}
            onContinue={() => onContinue(day.date)}
            focusChosen={focusChosen}
            scrollable={wide}
          />
        )}
      </Column>
    </>
  );
}

function Slots({
  ref,
  day,
  chosenStart,
  onChoose,
  onContinue,
  focusChosen,
  scrollable,
}: {
  ref: React.Ref<HTMLElement>;
  day: SlotDay;
  chosenStart: string | null;
  onChoose: (startsAt: string) => void;
  onContinue: () => void;
  focusChosen: boolean;
  scrollable: boolean;
}) {
  const headingId = useId();
  const chosenRef = useRef<HTMLButtonElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when the slots appear.
  useEffect(() => {
    if (focusChosen) chosenRef.current?.focus();
  }, []);
  const free = day.slots.filter((slot) => slot.status === "free");

  return (
    <Box
      component="section"
      ref={ref}
      aria-labelledby={headingId}
      style={{ scrollMarginTop: "var(--mantine-spacing-md)" }}
    >
      <Title order={2} size="h5" id={headingId} mb="sm" style={{ textTransform: "capitalize" }}>
        {formatDay(day.date)}
      </Title>
      {free.length === 0 ? (
        <Text c="dimmed">Нет свободного времени. Выберите другой день.</Text>
      ) : (
        <Stack gap={6} mah={scrollable ? 380 : undefined} style={{ overflowY: "auto" }}>
          {free.map((slot) => {
            const chosen = slot.startsAt === chosenStart;
            return (
              <Group key={slot.startsAt} gap={6} grow wrap="nowrap">
                <Button
                  ref={chosen ? chosenRef : undefined}
                  variant={chosen ? "filled" : "default"}
                  color={chosen ? "dark" : undefined}
                  aria-pressed={chosen}
                  onClick={() => onChoose(slot.startsAt)}
                >
                  {formatTime(slot.startsAt)}
                </Button>
                {chosen && (
                  <Button color="orange" onClick={onContinue}>
                    Продолжить
                  </Button>
                )}
              </Group>
            );
          })}
        </Stack>
      )}
    </Box>
  );
}

function EventTypeArchived() {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => headingRef.current?.focus(), []);

  return (
    <Container size="sm" py="xl">
      <Stack gap="md" align="flex-start">
        <Title order={1} ref={headingRef} tabIndex={-1}>
          Этот тип встречи больше не проводится
        </Title>
        <Text c="dimmed">Выберите другой тип встречи из каталога.</Text>
        <Anchor component={Link} to="/book">
          К выбору типа встречи
        </Anchor>
      </Stack>
    </Container>
  );
}

function EventTypeNotFound() {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => headingRef.current?.focus(), []);

  return (
    <Container size="sm" py="xl">
      <Stack gap="md" align="flex-start">
        <Title order={1} ref={headingRef} tabIndex={-1}>
          Тип встречи не найден
        </Title>
        <Text c="dimmed">Возможно, ссылка устарела. Выберите тип встречи из списка.</Text>
        <Anchor component={Link} to="/book">
          К выбору типа встречи
        </Anchor>
      </Stack>
    </Container>
  );
}

function BookingConfirmation({ booking, eventType }: { booking: Booking; eventType: EventType }) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => headingRef.current?.focus(), []);

  return (
    <Container size="sm" py="xl">
      <Paper withBorder radius="lg" p="xl">
        <Stack gap="md">
          <Group gap="sm">
            <Text component="span" c="green" fz={28} lh={1} aria-hidden>
              ✓
            </Text>
            <Title order={1} size="h2" ref={headingRef} tabIndex={-1}>
              Вы записаны
            </Title>
          </Group>
          <Stack gap={4}>
            <Text fw={600}>{eventType.title}</Text>
            <Text>{formatSlot(booking.startsAt, booking.endsAt)} (МСК)</Text>
            <Text c="dimmed">{formatDuration(eventType.durationMinutes)}</Text>
          </Stack>
          <Stack gap={4}>
            <Text>{booking.guestName}</Text>
            <Text style={{ overflowWrap: "anywhere" }}>{booking.guestEmail}</Text>
            {booking.note !== "" && (
              <Text c="dimmed" style={{ whiteSpace: "pre-line", overflowWrap: "anywhere" }}>
                {booking.note}
              </Text>
            )}
          </Stack>
          <Group>
            <Button component={Link} to="/book">
              Записаться ещё
            </Button>
            <Button component={Link} to="/" variant="default">
              На главную
            </Button>
          </Group>
        </Stack>
      </Paper>
    </Container>
  );
}
