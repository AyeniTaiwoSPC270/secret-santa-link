import { test, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
vi.mock('../lib/api', () => ({ getGroup: vi.fn(), reveal: vi.fn(), joinGroup: vi.fn(), recover: vi.fn() }));
import * as api from '../lib/api';
import { getSeat, saveSeat } from '../lib/tokens';
import Group from './Group.svelte';

const g = { name: 'Office party', budget_amount: 25, budget_currency: 'USD', gift_date: '2026-12-24', drawn: false, members: ['Ada', 'Bo'] };
const mock = api as unknown as Record<'getGroup' | 'reveal' | 'joinGroup' | 'recover', ReturnType<typeof vi.fn>>;
beforeEach(() => {
  for (const f of Object.values(mock)) f.mockReset();
  mock.getGroup.mockResolvedValue(g);
});
const show = () => render(Group, { slug: 'abc234' });

test('a newcomer sees the group and can join, then gets the code once', async () => {
  const user = userEvent.setup();
  mock.joinGroup.mockResolvedValue({ memberToken: 'tok', recoveryCode: 'ABCD2345' });
  mock.reveal.mockResolvedValue({ me: 'Cy', drawn: false });
  show();
  expect(await screen.findByRole('heading', { level: 1, name: 'Office party' })).toBeInTheDocument();
  expect(screen.getByText('$25')).toBeInTheDocument();
  expect(screen.getByText('Bo')).toBeInTheDocument();
  await user.type(screen.getAllByLabelText('Your name')[0], 'Cy');
  await user.type(screen.getByLabelText('Your wishlist (optional)'), 'Tea');
  mock.getGroup.mockResolvedValue({ ...g, members: ['Ada', 'Bo', 'Cy'] });
  await user.click(screen.getByRole('button', { name: 'Join the group' }));
  expect(mock.joinGroup).toHaveBeenCalledWith('abc234', 'Cy', 'Tea');
  expect(await screen.findByText('ABCD 2345')).toBeInTheDocument();
  expect(getSeat('abc234')).toEqual({ member: 'tok' });
  await user.click(screen.getByRole('button', { name: "I've saved it" }));
  expect(screen.queryByText('ABCD 2345')).toBeNull();
  expect(screen.getByText(/You're in, Cy/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Join the group' })).toBeNull();
});
test('a taken name is explained under the field', async () => {
  const user = userEvent.setup();
  mock.joinGroup.mockRejectedValue(new Error("Someone with that name is already in. Add an initial, or use your recovery code if that's you."));
  show();
  await user.type((await screen.findAllByLabelText('Your name'))[0], 'Bo');
  await user.click(screen.getByRole('button', { name: 'Join the group' }));
  expect(await screen.findByText(/Add an initial/)).toBeInTheDocument();
  expect(getSeat('abc234')).toEqual({});
});
test('the match stays hidden until the gift is opened', async () => {
  const user = userEvent.setup();
  saveSeat('abc234', { member: 'tok' });
  mock.getGroup.mockResolvedValue({ ...g, drawn: true });
  mock.reveal.mockResolvedValue({ me: 'Ada', drawn: true, giftee: { name: 'Bo', wishlist: 'Blue socks' } });
  const { container } = show();
  const open = await screen.findByRole('button', { name: 'Open your gift' });
  expect(container.textContent).not.toContain('Blue socks');
  await user.click(open);
  const name = screen.getByRole('heading', { level: 1, name: /You are Secret Santa for Bo/ });
  expect(name).toHaveFocus();
  expect(screen.getByText(/Blue socks/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Add to calendar' })).toBeInTheDocument();
  expect(container.querySelectorAll('h1')).toHaveLength(1);
});
test('no wishlist and no date are handled', async () => {
  const user = userEvent.setup();
  saveSeat('abc234', { member: 'tok' });
  mock.getGroup.mockResolvedValue({ ...g, drawn: true, gift_date: null, budget_amount: null, budget_currency: null });
  mock.reveal.mockResolvedValue({ me: 'Ada', drawn: true, giftee: { name: 'Bo', wishlist: null } });
  show();
  await user.click(await screen.findByRole('button', { name: 'Open your gift' }));
  expect(screen.getByText(/didn't leave a wishlist/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Add to calendar' })).toBeNull();
});
test('after the draw a stranger gets the recovery form, which brings the match back', async () => {
  const user = userEvent.setup();
  mock.getGroup.mockResolvedValue({ ...g, drawn: true });
  show();
  expect(await screen.findByRole('heading', { name: 'The draw is done' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Join the group' })).toBeNull();
  mock.recover.mockRejectedValueOnce(new Error("That name and code don't match."));
  await user.type(screen.getByLabelText('Your name'), 'Ada');
  await user.type(screen.getByLabelText('Recovery code'), 'abcd 2345');
  await user.click(screen.getByRole('button', { name: 'Get back in' }));
  expect(await screen.findByText("That name and code don't match.")).toBeInTheDocument();
  mock.recover.mockResolvedValue({ memberToken: 'new', name: 'Ada' });
  mock.reveal.mockResolvedValue({ me: 'Ada', drawn: true, giftee: { name: 'Bo', wishlist: null } });
  await user.click(screen.getByRole('button', { name: 'Get back in' }));
  expect(await screen.findByRole('button', { name: 'Open your gift' })).toBeInTheDocument();
  expect(getSeat('abc234')).toEqual({ member: 'new' });
});
test('someone removed before the draw is told kindly and can rejoin', async () => {
  saveSeat('abc234', { member: 'old' });
  mock.reveal.mockResolvedValue(null);
  show();
  expect(await screen.findByText(/not in this group any more/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Join the group' })).toBeInTheDocument();
  expect(getSeat('abc234')).toEqual({});
});
test('ended for people who were in it, not found for everyone else', async () => {
  mock.getGroup.mockResolvedValue(null); mock.reveal.mockResolvedValue(null);
  const { unmount } = show();
  expect(await screen.findByRole('heading', { name: "We can't find this group" })).toBeInTheDocument();
  unmount();
  saveSeat('abc234', { member: 'tok' }); show();
  expect(await screen.findByRole('heading', { name: 'This group has ended' })).toBeInTheDocument();
});
test('a connection problem offers a retry and does not forget the seat', async () => {
  const user = userEvent.setup();
  saveSeat('abc234', { member: 'tok' });
  mock.getGroup.mockRejectedValueOnce(new Error("Couldn't connect. Check your internet and try again."));
  mock.reveal.mockResolvedValue({ me: 'Ada', drawn: false });
  show();
  expect(await screen.findByText(/Couldn't connect/)).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText(/You're in, Ada/)).toBeInTheDocument();
  expect(getSeat('abc234')).toEqual({ member: 'tok' });
});
test('coming back to the tab picks up the draw without losing an unsaved code', async () => {
  const user = userEvent.setup();
  mock.joinGroup.mockResolvedValue({ memberToken: 'tok', recoveryCode: 'ABCD2345' });
  mock.reveal.mockResolvedValue({ me: 'Cy', drawn: false });
  show();
  await user.type((await screen.findAllByLabelText('Your name'))[0], 'Cy');
  await user.click(screen.getByRole('button', { name: 'Join the group' }));
  await screen.findByText('ABCD 2345');
  mock.getGroup.mockResolvedValue({ ...g, drawn: true });
  mock.reveal.mockResolvedValue({ me: 'Cy', drawn: true, giftee: { name: 'Bo', wishlist: null } });
  document.dispatchEvent(new Event('visibilitychange'));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Open your gift' })).toBeInTheDocument());
  expect(screen.getByText('ABCD 2345')).toBeInTheDocument();
});
test('the organizer finds their page from the join link on their own device only', async () => {
  saveSeat('abc234', { member: 'tok', organizer: 'org' });
  mock.reveal.mockResolvedValue({ me: 'Ada', drawn: false });
  show();
  expect(await screen.findByRole('link', { name: 'Go to your organizer page' })).toHaveAttribute('href', '#/o/abc234/org');
});
