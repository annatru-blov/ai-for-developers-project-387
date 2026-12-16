import { Box, Button, Container, List, Paper, SimpleGrid, Stack, Text, Title } from "@mantine/core";
import { Link } from "react-router";

const steps = [
  "Выберите тип встречи",
  "Выберите свободный слот в ближайшие 14 дней",
  "Оставьте имя и email — бронирование готово",
];

const accent = { from: "orange.5", to: "red.5", deg: 135 };

function StepDot() {
  return (
    <Box
      w={10}
      h={10}
      style={{
        borderRadius: "50%",
        background:
          "linear-gradient(135deg, var(--mantine-color-orange-5), var(--mantine-color-red-5))",
      }}
    />
  );
}

export function HomePage() {
  return (
    <Box
      py={{ base: 48, md: 96 }}
      style={{
        background:
          "linear-gradient(180deg, var(--mantine-color-orange-0) 0%, var(--mantine-color-body) 100%)",
      }}
    >
      <Container size="lg">
        <SimpleGrid
          cols={{ base: 1, md: 2 }}
          spacing={{ base: 40, md: 64 }}
          style={{ alignItems: "center" }}
        >
          <Stack gap="xl" align="flex-start">
            <Title order={1} fz={{ base: 40, md: 56 }} fw={800} lh={1.1}>
              Календарь{" "}
              <Text span inherit variant="gradient" gradient={accent}>
                звонков
              </Text>
            </Title>
            <Text size="xl" c="dimmed" maw={460}>
              Запишитесь на звонок за минуту: без регистрации, только свободное время
            </Text>
            <Button
              component={Link}
              to="/book"
              size="lg"
              radius="xl"
              variant="gradient"
              gradient={accent}
            >
              Записаться
            </Button>
          </Stack>

          <Paper shadow="md" radius="lg" p={{ base: "lg", md: "xl" }} withBorder>
            <Title order={2} size="h3" mb="lg">
              Как это работает
            </Title>
            <List spacing="md" size="lg" center icon={<StepDot />}>
              {steps.map((step) => (
                <List.Item key={step}>{step}</List.Item>
              ))}
            </List>
          </Paper>
        </SimpleGrid>
      </Container>
    </Box>
  );
}
