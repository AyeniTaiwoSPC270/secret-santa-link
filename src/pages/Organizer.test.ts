import { test, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
vi.mock('../lib/api', () => ({ getGroupOwner: vi.fn(), removeMember: vi.fn(), draw: vi.fn() }));
import * as api from '../lib/api';
import { getSeat } from '../lib/tokens';
import Organizer from './Organizer.svelte';

const mock = api as unknown as Record<'getGroupOwner' | 'removeMember' | 'draw', ReturnType<typeof vi.fn>>;
const people = (...names: string[]) => names.map((name, i) => ({ id: `id-${name}`, name, is_organizer: i === 0 }));
const g = { name: 'Office party', budget_amount: null, budget_currency: null, gift_date: null, drawn: false, members: people('Ada', 'Bo', 'Cy') };
beforeEach(() => { for (const f of Object.values(mock)) f.mockReset(); mock.getGroupOwner.mockResolvedValue(g); });
const show = () => render(Organizer, { slug: 'abc234', token: 'orgtoken' });

test('with two people the draw is off and says why', async () => {
  mock.getGroupOwner.mockResolvedValue({ ...g, members: people('Ada', 'Bo') });
  show();
  const b = await screen.findByRole('button', { name: 'Draw names' });
  expect(b).toBeDisabled();
  expect(b).toHaveAccessibleDescription(/at least 3 people. 1 more to go/);
});
test('drawing asks first, and cancel does nothing', async () => {
  const user = userEvent.setup(); show();
  await user.click(await screen.findByRole('button', { name: 'Draw names' }));
  const d = screen.getByRole('dialog');
  expect(d).toHaveTextContent('This cannot be undone');
  await user.click(within(d).getByRole('button', { name: 'Not yet' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(mock.draw).not.toHaveBeenCalled();
});
test('after confirming, the page says it is done and shows no matches', async () => {
  const user = userEvent.setup(); show();
  await user.click(await screen.findByRole('button', { name: 'Draw names' }));
  mock.getGroupOwner.mockResolvedValue({ ...g, drawn: true });
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Draw now' }));
  expect(mock.draw).toHaveBeenCalledWith('abc234', 'orgtoken');
  expect(await screen.findByRole('heading', { name: 'Names are drawn' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'See who you got' })).toHaveAttribute('href', '#/g/abc234');
  expect(screen.queryByRole('button', { name: /Remove/ })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Draw names' })).toBeNull();
  expect(screen.getByText(/start a new group/i)).toBeInTheDocument();
});
test('a failed draw shows the reason and reloads the list', async () => {
  const user = userEvent.setup(); show();
  await user.click(await screen.findByRole('button', { name: 'Draw names' }));
  mock.draw.mockRejectedValue(new Error('Names have already been drawn.'));
  mock.getGroupOwner.mockResolvedValue({ ...g, drawn: true });
  await user.click(screen.getByRole('button', { name: 'Draw now' }));
  expect(await screen.findByText('Names have already been drawn.')).toBeInTheDocument();
  expect(await screen.findByRole('heading', { name: 'Names are drawn' })).toBeInTheDocument();
});
test('removing asks first; the organizer has no remove button', async () => {
  const user = userEvent.setup(); show();
  await user.click(await screen.findByRole('button', { name: 'Remove Bo' }));
  expect(screen.queryByRole('button', { name: 'Remove Ada' })).toBeNull();
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Remove' }));
  expect(mock.removeMember).toHaveBeenCalledWith('abc234', 'orgtoken', 'id-Bo');
});
test('the shareable link is the join link; the organizer link is marked private and remembered', async () => {
  const { container } = show();
  expect(await screen.findByLabelText('Join link')).toHaveValue('http://localhost:3000/#/g/abc234');
  expect(screen.getByLabelText('Organizer link')).toHaveValue('http://localhost:3000/#/o/abc234/orgtoken');
  expect(screen.getByText(/Keep this one to yourself/)).toBeInTheDocument();
  for (const a of container.querySelectorAll<HTMLAnchorElement>('a[target=_blank]')) expect(a.href).not.toMatch(/orgtoken|Office|Bo/);
  expect(getSeat('abc234').organizer).toBe('orgtoken');
  expect(container.querySelectorAll('.btn--primary')).toHaveLength(1);
});
test('a wrong or ended organizer link', async () => {
  mock.getGroupOwner.mockResolvedValue(null); show();
  expect(await screen.findByRole('heading', { name: "We can't find this group" })).toBeInTheDocument();
  expect(getSeat('abc234')).toEqual({});
});
