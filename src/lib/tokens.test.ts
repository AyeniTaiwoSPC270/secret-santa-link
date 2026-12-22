import { test, expect, vi, afterEach } from 'vitest';
import { getSeat, saveSeat, clearSeat, storageWorks } from './tokens';

afterEach(() => vi.restoreAllMocks());
test('keeps one seat per group', () => {
  saveSeat('one', { member: 'm1' }); saveSeat('two', { member: 'm2', organizer: 'o2' });
  expect(getSeat('one')).toEqual({ member: 'm1' });
  expect(getSeat('two')).toEqual({ member: 'm2', organizer: 'o2' });
  expect(getSeat('three')).toEqual({});
});
test('saving merges, clearing the member keeps the organizer link', () => {
  saveSeat('g', { organizer: 'o' }); saveSeat('g', { member: 'm' });
  expect(getSeat('g')).toEqual({ organizer: 'o', member: 'm' });
  clearSeat('g', 'member');
  expect(getSeat('g')).toEqual({ organizer: 'o' });
  clearSeat('g');
  expect(getSeat('g')).toEqual({});
});
test('junk in storage reads as no seat', () => {
  localStorage.setItem('secret-santa:g', '{oops'); expect(getSeat('g')).toEqual({});
  localStorage.setItem('secret-santa:g', '"str"'); expect(getSeat('g')).toEqual({});
  localStorage.setItem('secret-santa:g', '{"member":5}'); expect(getSeat('g')).toEqual({});
});
test('works for this visit when storage is blocked', () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
  expect(storageWorks()).toBe(false);
  saveSeat('blocked', { member: 'm' });
  expect(getSeat('blocked')).toEqual({ member: 'm' });
});
