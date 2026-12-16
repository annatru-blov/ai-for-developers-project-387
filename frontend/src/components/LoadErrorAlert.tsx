import { Alert, Button, Stack, Text } from "@mantine/core";

/** Shown instead of a section whose data failed to load (network, 5xx or unexpected response). */
export function LoadErrorAlert({ onRetry }: { onRetry: () => void }) {
  return (
    <Alert color="red" variant="light" role="alert">
      <Stack gap="sm" align="flex-start">
        <Text size="sm">
          Не удалось загрузить данные. Проверьте подключение и попробуйте ещё раз.
        </Text>
        <Button variant="white" color="red" size="xs" onClick={onRetry}>
          Повторить
        </Button>
      </Stack>
    </Alert>
  );
}
