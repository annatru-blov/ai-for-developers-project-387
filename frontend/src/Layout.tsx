import { Anchor, Box, Container, Group } from "@mantine/core";
import { Link, Outlet } from "react-router";

export function Layout() {
  return (
    <>
      <Box
        component="header"
        py="md"
        style={{ borderBottom: "1px solid var(--mantine-color-gray-2)" }}
      >
        <Container size="lg">
          <Group justify="space-between" wrap="nowrap">
            <Anchor component={Link} to="/" fw={800} fz="lg" lh={1.2} c="dark" underline="never">
              Календарь звонков
            </Anchor>
            <Group gap="lg" component="nav" wrap="nowrap">
              <Anchor component={Link} to="/book" c="dark.4" fw={500} underline="hover">
                Записаться
              </Anchor>
              <Anchor component={Link} to="/admin" c="dark.4" fw={500} underline="hover">
                Админка
              </Anchor>
            </Group>
          </Group>
        </Container>
      </Box>
      <main>
        <Outlet />
      </main>
    </>
  );
}
