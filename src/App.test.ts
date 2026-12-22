import { test, expect } from 'vitest';
import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import App from './App.svelte';

test('the skip link moves focus to the main content without changing the route', async () => {
  location.hash = ''; render(App);
  await userEvent.setup().click(screen.getByRole('link', { name: 'Skip to content' }));
  expect(location.hash).toBe('');
  expect(document.activeElement?.id).toBe('main');
});
test('an unknown address says so and leads home', () => {
  location.hash = '#/nope'; render(App);
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent("We can't find this group");
  expect(screen.getByRole('link', { name: 'Start a new group' })).toHaveAttribute('href', '#/');
});
