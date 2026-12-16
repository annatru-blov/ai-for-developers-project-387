import { Anchor, Container, Stack, Text, Title } from "@mantine/core";
import { Link } from "react-router";

type MessagePageProps = {
  title: string;
  description: string;
};

/** A screen with a title, a short message and a link back to the home page. */
export function MessagePage({ title, description }: MessagePageProps) {
  return (
    <Container size="sm" py="xl">
      <Stack gap="md" align="flex-start">
        <Title order={1}>{title}</Title>
        <Text c="dimmed">{description}</Text>
        <Anchor component={Link} to="/">
          На главную
        </Anchor>
      </Stack>
    </Container>
  );
}
