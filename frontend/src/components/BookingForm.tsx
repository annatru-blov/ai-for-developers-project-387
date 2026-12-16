import { Alert, Button, Group, Stack, Textarea, TextInput } from "@mantine/core";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { type Booking, createBooking, type Slot } from "../api/index.ts";

export type BookingValues = { guestName: string; guestEmail: string; note: string };
type Field = keyof BookingValues;
type Errors = Partial<Record<Field, string>>;

export const emptyBookingValues: BookingValues = { guestName: "", guestEmail: "", note: "" };

/** Why the chosen slot can no longer be booked; the guest goes back to the calendar. */
export type SlotGone = "slot_taken" | "slot_passed" | "slot_not_offered";

const fieldOrder: Field[] = ["guestName", "guestEmail", "note"];

/** The `email` format of the contract's validator (ajv-formats, full mode). */
const emailFormat =
  /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i;

const messages = {
  nameRequired: "Введите имя",
  nameTooLong: "Имя — не длиннее 100 символов",
  emailRequired: "Введите email",
  emailInvalid: "Проверьте email, например anna@example.com",
  noteTooLong: "Заметка — не длиннее 500 символов",
};

/** The contract's rules for `CreateBooking`, checked on trimmed values. */
function validate(values: BookingValues): Errors {
  const errors: Errors = {};
  const name = values.guestName.trim();
  if (name === "") errors.guestName = messages.nameRequired;
  else if (name.length > 100) errors.guestName = messages.nameTooLong;
  const email = values.guestEmail.trim();
  if (email === "") errors.guestEmail = messages.emailRequired;
  else if (email.length > 254 || !emailFormat.test(email))
    errors.guestEmail = messages.emailInvalid;
  if (values.note.trim().length > 500) errors.note = messages.noteTooLong;
  return errors;
}

/** Text for a field the server rejected: the client's own message, or a general one. */
function serverFieldMessage(field: Field, values: BookingValues): string {
  const own = validate(values)[field];
  if (own !== undefined) return own;
  return {
    guestName: "Проверьте имя",
    guestEmail: messages.emailInvalid,
    note: messages.noteTooLong,
  }[field];
}

type Failure = "network" | "invalid";

type Props = {
  eventTypeId: string;
  slot: Slot;
  values: BookingValues;
  onChange: (values: BookingValues) => void;
  onBack: () => void;
  onBooked: (booking: Booking) => void;
  onSlotGone: (reason: SlotGone) => void;
  onEventTypeNotFound: () => void;
  onEventTypeArchived: () => void;
};

/**
 * The booking step of the slot calendar. Fields are checked on submit, then on every change;
 * server field errors show under the fields. Network errors, 5xx and unexpected answers show an
 * Alert above the form and keep the entered data.
 */
export function BookingForm({
  eventTypeId,
  slot,
  values,
  onChange,
  onBack,
  onBooked,
  onSlotGone,
  onEventTypeNotFound,
  onEventTypeArchived,
}: Props) {
  const [errors, setErrors] = useState<Errors>({});
  const [validateOnChange, setValidateOnChange] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const inFlight = useRef(false);
  const inputs = useRef<Partial<Record<Field, HTMLElement | null>>>({});
  // Focus moves after the render that enables the fields again.
  const [focusField, setFocusField] = useState<{ field: Field } | null>({ field: "guestName" });

  useEffect(() => {
    if (focusField !== null) inputs.current[focusField.field]?.focus();
  }, [focusField]);

  function change(field: Field, value: string) {
    const next = { ...values, [field]: value };
    onChange(next);
    if (validateOnChange) setErrors(validate(next));
  }

  function showErrors(found: Errors) {
    setErrors(found);
    const first = fieldOrder.find((field) => found[field]);
    if (first) setFocusField({ field: first });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (inFlight.current) return;
    setValidateOnChange(true);
    const found = validate(values);
    if (Object.keys(found).length > 0) {
      showErrors(found);
      return;
    }
    setErrors({});

    inFlight.current = true;
    setSubmitting(true);
    setFailure(null);
    const note = values.note.trim();
    const { data, error, response } = await createBooking({
      body: {
        eventTypeId,
        startsAt: slot.startsAt,
        guestName: values.guestName.trim(),
        guestEmail: values.guestEmail.trim(),
        ...(note === "" ? {} : { note }),
      },
    });
    inFlight.current = false;
    setSubmitting(false);

    if (response?.status === 201 && data) return onBooked(data);
    const status = response?.status;
    const code = error?.code;
    if (status === 409 && (code === "slot_taken" || code === "slot_passed")) {
      return onSlotGone(code);
    }
    if (status === 400 && code === "slot_not_offered") return onSlotGone(code);
    if (status === 404 && code === "event_type_not_found") return onEventTypeNotFound();
    if (status === 409 && code === "event_type_archived") return onEventTypeArchived();
    if (status === 400 && error?.code === "validation_error" && Array.isArray(error.fields)) {
      const serverErrors: Errors = {};
      for (const { field } of error.fields) {
        if (fieldOrder.includes(field as Field)) {
          serverErrors[field as Field] = serverFieldMessage(field as Field, values);
        }
      }
      if (Object.keys(serverErrors).length > 0) return showErrors(serverErrors);
      return setFailure("invalid");
    }
    setFailure("network");
  }

  return (
    <form onSubmit={submit} noValidate>
      <Stack gap="md">
        {failure !== null && (
          <Alert color="red" variant="light" role="alert">
            {failure === "network"
              ? "Не удалось отправить. Проверьте подключение и попробуйте ещё раз."
              : "Не удалось отправить форму. Проверьте данные"}
          </Alert>
        )}
        <TextInput
          ref={(element) => {
            inputs.current.guestName = element;
          }}
          label="Имя"
          withAsterisk
          autoComplete="name"
          value={values.guestName}
          onChange={(event) => change("guestName", event.currentTarget.value)}
          error={errors.guestName}
          disabled={submitting}
        />
        <TextInput
          ref={(element) => {
            inputs.current.guestEmail = element;
          }}
          label="Email"
          withAsterisk
          type="email"
          autoComplete="email"
          value={values.guestEmail}
          onChange={(event) => change("guestEmail", event.currentTarget.value)}
          error={errors.guestEmail}
          disabled={submitting}
        />
        <Textarea
          ref={(element) => {
            inputs.current.note = element;
          }}
          label="Заметка"
          placeholder="Что обсудить на звонке"
          autosize
          minRows={3}
          maxRows={8}
          value={values.note}
          onChange={(event) => change("note", event.currentTarget.value)}
          description={`${values.note.length}/500`}
          inputWrapperOrder={["label", "input", "description", "error"]}
          error={errors.note}
          disabled={submitting}
        />
        <Group justify="space-between">
          <Button variant="default" onClick={onBack} disabled={submitting}>
            ← Назад
          </Button>
          <Button type="submit" color="orange" loading={submitting}>
            Забронировать
          </Button>
        </Group>
      </Stack>
    </form>
  );
}
