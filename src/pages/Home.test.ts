import { test, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
vi.mock('../lib/api', () => ({ createGroup: vi.fn() }));
import { createGroup } from '../lib/api';
import { getSeat } from '../lib/tokens';
import Home from './Home.svelte';

const made = { slug: 'abc234', organizerToken: 'orgtoken', memberToken: 'memtoken', recoveryCode: 'ABCD2345' };
beforeEach(() => { (createGroup as any).mockReset().mockResolvedValue(made); });
async function create(user = userEvent.setup()) {
  await user.type(screen.getByLabelText('Group name'), 'Office party');
  await user.type(screen.getByLabelText('Your name'), 'Ada');
  await user.click(screen.getByRole('button', { name: 'Create the group' }));
}

test('creating shows the join link, the code and the organizer link, and keeps the seat on this device', async () => {
  const { container } = render(Home); await create();
  expect(await screen.findByLabelText('Join link')).toHaveValue('http://localhost:3000/#/g/abc234');
  expect(screen.getByLabelText('Organizer link')).toHaveValue('http://localhost:3000/#/o/abc234/orgtoken');
  expect(screen.getByText('ABCD 2345')).toBeInTheDocument();
  expect(screen.getByText(/anyone with it can remove people and draw/i)).toBeInTheDocument();
  expect(getSeat('abc234')).toEqual({ member: 'memtoken', organizer: 'orgtoken' });
  for (const a of container.querySelectorAll<HTMLAnchorElement>('a[target=_blank]')) expect(a.href).not.toMatch(/orgtoken|memtoken|Ada|Office/);
  expect(container.querySelectorAll('.btn--primary')).toHaveLength(1);
});
test('sends every field', async () => {
  const user = userEvent.setup(); render(Home);
  await user.type(screen.getByLabelText('Your wishlist (optional)'), 'Tea');
  await user.type(screen.getByLabelText('Budget (optional)'), '25');
  await user.selectOptions(screen.getByLabelText('Currency'), 'GBP');
  const { toDateString } = await import('../lib/dates');
  const today = toDateString(new Date());
  await user.type(screen.getByLabelText('Gift date (optional)'), today);
  await create(user);
  expect(createGroup).toHaveBeenCalledWith({ name: 'Office party', organizer: 'Ada', wishlist: 'Tea', budget: 25, currency: 'GBP', date: today });
});
test('errors sit under their fields, focus goes to the first, and nothing is sent', async () => {
  const user = userEvent.setup(); render(Home);
  await user.type(screen.getByLabelText('Your name'), 'see bit.ly/x');
  await user.type(screen.getByLabelText('Budget (optional)'), '0');
  await user.click(screen.getByRole('button', { name: 'Create the group' }));
  const name = screen.getByLabelText('Group name');
  expect(name).toHaveFocus();
  expect(name).toHaveAccessibleDescription(/Write your group name\./);
  expect(screen.getByLabelText('Your name')).toHaveAccessibleDescription(/without a link/);
  expect(screen.getByLabelText('Budget (optional)')).toBeInvalid();
  expect(createGroup).not.toHaveBeenCalled();
});
test('a half-typed date is an error, not a group without a date', async () => {
  render(Home);
  const date = screen.getByLabelText('Gift date (optional)');
  Object.defineProperty(date, 'validity', { value: { badInput: true } });
  await create();
  expect(date).toHaveAccessibleDescription(/from the calendar/);
  expect(createGroup).not.toHaveBeenCalled();
});
test('the one-time code comes before the link that leaves the page', async () => {
  render(Home); await create();
  const code = await screen.findByText('ABCD 2345');
  expect(code.compareDocumentPosition(screen.getByRole('link', { name: 'Go to your organizer page' })) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});
test('a refused create shows the reason and lets you retry', async () => {
  (createGroup as any).mockRejectedValue(new Error('Lots of groups are being made right now. Try again in a minute.'));
  render(Home); await create();
  expect(await screen.findByText(/Lots of groups/)).toHaveAttribute('role', 'alert');
  expect(screen.getByRole('button', { name: 'Create the group' })).toBeEnabled();
});
test('one heading, one primary button, three steps, one draw only', () => {
  const { container } = render(Home);
  expect(container.querySelectorAll('h1')).toHaveLength(1);
  expect(container.querySelectorAll('.btn--primary')).toHaveLength(1);
  expect(container.querySelectorAll('.steps li')).toHaveLength(3);
});
