import {
  Alert,
  Button,
  Group,
  Modal,
  NumberInput,
  Stack,
  Textarea,
  TextInput,
} from "@mantine/core";
import { type FormEvent, useRef, useState } from "react";
import { createEventType, type EventType } from "../api/index.ts";
import { formatDuration } from "../format.ts";

type Values = { title: string; description: string; durationMinutes: number | string };
type Field = keyof Values;
type Errors = Partial<Record<Field, string>>;

const fieldOrder: Field[] = ["title", "description", "durationMinutes"];
const empty: Values = { title: "", description: "", durationMinutes: "" };

function validate(values: Values): Errors {
  const errors: Errors = {};
  const title = values.title.trim();
  if (title === "") errors.title = "Введите название";
  else if (title.length > 100) errors.title = "Не длиннее 100 символов";
  if (values.description.trim().length > 500) errors.description = "Не длиннее 500 символов";
  const duration = values.durationMinutes;
  if (duration === "") errors.durationMinutes = "Укажите длительность";
  else if (!isDuration(duration)) errors.durationMinutes = "От 1 до 540 минут";
  return errors;
}

/** Text for a field the server rejected: the client's own message, or a general one. */
function serverFieldMessage(field: Field, values: Values): string {
  const own = validate(values)[field];
  if (own !== undefined) return own;
  return {
    title: "Проверьте название",
    description: "Не длиннее 500 символов",
    durationMinutes: "От 1 до 540 минут",
  }[field];
}

function isDuration(value: number | string): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 540;
}

type Props = {
  opened: boolean;
  onClose: () => void;
  onCreated: (eventType: EventType) => void;
};

/**
 * «Создать тип встречи». Fields are checked on submit, then on every change. Server field errors
 * show under the fields; network errors and 5xx show an Alert and keep the entered data.
 */
export function CreateEventTypeModal({ opened, onClose, onCreated }: Props) {
  const [values, setValues] = useState<Values>(empty);
  const [errors, setErrors] = useState<Errors>({});
  const [validateOnChange, setValidateOnChange] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitFailed, setSubmitFailed] = useState(false);
  const inputs = useRef<Partial<Record<Field, HTMLElement | null>>>({});

  function reset() {
    setValues(empty);
    setErrors({});
    setValidateOnChange(false);
    setSubmitFailed(false);
  }

  function change<F extends Field>(field: F, value: Values[F]) {
    const next = { ...values, [field]: value };
    setValues(next);
    if (validateOnChange) setErrors(validate(next));
  }

  function focusFirstInvalid(found: Errors) {
    const first = fieldOrder.find((field) => found[field]);
    if (first) inputs.current[first]?.focus();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setValidateOnChange(true);
    const found = validate(values);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      focusFirstInvalid(found);
      return;
    }

    setSubmitting(true);
    setSubmitFailed(false);
    const { data, error, response } = await createEventType({
      body: {
        title: values.title.trim(),
        description: values.description.trim(),
        durationMinutes: values.durationMinutes as number,
      },
    });
    setSubmitting(false);

    if (response?.status === 201 && data) {
      onCreated(data);
      reset();
      return;
    }
    const serverErrors: Errors = {};
    if (error?.code === "validation_error") {
      for (const { field } of error.fields) {
        if (fieldOrder.includes(field as Field)) {
          serverErrors[field as Field] = serverFieldMessage(field as Field, values);
        }
      }
    }
    if (Object.keys(serverErrors).length > 0) {
      setErrors(serverErrors);
      focusFirstInvalid(serverErrors);
    } else {
      setSubmitFailed(true);
    }
  }

  function close() {
    if (submitting) return;
    reset();
    onClose();
  }

  const duration = values.durationMinutes;

  return (
    <Modal
      opened={opened}
      onClose={close}
      title="Создать тип встречи"
      closeOnEscape={!submitting}
      closeOnClickOutside={!submitting}
      withCloseButton={!submitting}
      closeButtonProps={{ "aria-label": "Закрыть" }}
    >
      <form onSubmit={submit} noValidate>
        <Stack gap="md">
          {submitFailed && (
            <Alert color="red" variant="light" role="alert">
              Не удалось отправить. Проверьте подключение и попробуйте ещё раз.
            </Alert>
          )}
          <TextInput
            ref={(element) => {
              inputs.current.title = element;
            }}
            data-autofocus
            label="Название"
            withAsterisk
            value={values.title}
            onChange={(event) => change("title", event.currentTarget.value)}
            error={errors.title}
            disabled={submitting}
          />
          <Textarea
            ref={(element) => {
              inputs.current.description = element;
            }}
            label="Описание"
            autosize
            minRows={2}
            maxRows={6}
            value={values.description}
            onChange={(event) => change("description", event.currentTarget.value)}
            description={`${values.description.length} / 500`}
            inputWrapperOrder={["label", "input", "description", "error"]}
            error={errors.description}
            disabled={submitting}
          />
          <NumberInput
            ref={(element) => {
              inputs.current.durationMinutes = element;
            }}
            label="Длительность, мин"
            withAsterisk
            min={1}
            max={540}
            allowDecimal={false}
            allowNegative={false}
            clampBehavior="none"
            value={duration}
            onChange={(value) => change("durationMinutes", value)}
            description={isDuration(duration) ? `= ${formatDuration(duration)}` : undefined}
            inputWrapperOrder={["label", "input", "description", "error"]}
            error={errors.durationMinutes}
            disabled={submitting}
          />
          <Group justify="flex-end">
            <Button variant="default" onClick={close} disabled={submitting}>
              Отмена
            </Button>
            <Button type="submit" loading={submitting}>
              Создать
            </Button>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}
