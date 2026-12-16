/** Duration as the guest reads it: «15 мин», «1 ч», «1 ч 30 мин». */
export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} мин`;
  if (rest === 0) return `${hours} ч`;
  return `${hours} ч ${rest} мин`;
}

/** The owner's time zone: every slot and booking is shown in it, whatever the browser's zone. */
export const ownerTimeZone = "Europe/Moscow";

const ownerTime = new Intl.DateTimeFormat("ru-RU", {
  timeZone: ownerTimeZone,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** Moscow wall-clock time of a UTC instant: «10:00». */
export function formatTime(instant: string): string {
  return ownerTime.format(new Date(instant));
}

const longDay = new Intl.DateTimeFormat("ru-RU", {
  timeZone: "UTC",
  weekday: "long",
  day: "numeric",
  month: "long",
});

/** A calendar date (`YYYY-MM-DD`, already in owner time) as the guest reads it: «вторник, 15 декабря». */
export function formatDay(date: string): string {
  return longDay.format(new Date(`${date}T12:00:00Z`));
}

const ownerDay = new Intl.DateTimeFormat("ru-RU", {
  timeZone: ownerTimeZone,
  weekday: "long",
  day: "numeric",
  month: "long",
});

/** A slot or booking as the guest reads it, in Moscow time: «пятница, 18 декабря, 10:00–10:30». */
export function formatSlot(startsAt: string, endsAt: string): string {
  return `${ownerDay.format(new Date(startsAt))}, ${formatTime(startsAt)}–${formatTime(endsAt)}`;
}

const shortOwnerDay = new Intl.DateTimeFormat("ru-RU", {
  timeZone: ownerTimeZone,
  weekday: "short",
  day: "numeric",
  month: "short",
});

/** A booking as the owner scans it in a table, in Moscow time: «пн, 14 дек, 10:00–10:30». */
export function formatShortSlot(startsAt: string, endsAt: string): string {
  const day = shortOwnerDay
    .formatToParts(new Date(startsAt))
    .map((part) => (part.type === "month" ? part.value.replace(/\.$/, "") : part.value))
    .join("");
  return `${day}, ${formatTime(startsAt)}–${formatTime(endsAt)}`;
}
