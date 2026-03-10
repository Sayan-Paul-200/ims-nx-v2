import { Title } from '@mantine/core';

type PageTitleProps = {
  title: string;
  description?: string; // <--- Made Optional
};

export function PageTitle({ title, description }: PageTitleProps) {
  return (
    <Title></Title>
  );
}