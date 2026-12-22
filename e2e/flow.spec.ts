import { test, expect, type Browser, type Page } from '@playwright/test';

const shot = (p: Page, name: string) => p.screenshot({ path: `test-results/screens/${name}.png`, fullPage: true, animations: 'disabled' });
const noSideways = async (p: Page) => expect(await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
/** Fails the test on any script error or anything the security policy blocks. */
function strict(p: Page) {
  p.on('pageerror', (e) => { throw e; });
  p.on('console', (m) => { if (m.type() === 'error' && !/status of 400/.test(m.text())) throw new Error(m.text()); });
  return p;
}
async function phone(browser: Browser, options = {}) {
  const c = await browser.newContext({ viewport: { width: 390, height: 844 }, ...options });
  return strict(await c.newPage());
}
async function create(p: Page, name = 'Office party', me = 'Ada', extra = true) {
  await p.goto('/');
  await p.getByLabel('Group name').fill(name);
  await p.getByLabel('Your name').fill(me);
  if (extra) {
    await p.getByLabel('Your wishlist (optional)').fill('Hint of Ada');
    await p.getByLabel('Budget (optional)').fill('25');
    await p.getByLabel('Currency').selectOption('USD');
    const d = new Date(Date.now() + 9 * 864e5);
    await p.getByLabel('Gift date (optional)').fill(d.toISOString().slice(0, 10));
  }
  await p.getByRole('button', { name: 'Create the group' }).click();
  const join = await p.getByLabel('Join link', { exact: true }).inputValue();
  const own = await p.getByLabel('Organizer link', { exact: true }).inputValue();
  const code = (await p.locator('.code').textContent())!;
  return { join, own, code };
}
async function join(p: Page, link: string, name: string, wish = `Hint of ${name}`) {
  await p.goto(link);
  await p.getByLabel('Your name').first().fill(name);
  await p.getByLabel('Your wishlist (optional)').fill(wish);
  await p.getByRole('button', { name: 'Join the group' }).click();
  await expect(p.getByText(`You're in, ${name}`)).toBeVisible();
  return (await p.locator('.code').textContent())!;
}
async function giftee(p: Page) {
  await p.getByRole('button', { name: 'Open your gift' }).click();
  return (await p.locator('.nametag__name').textContent())!;
}

test('create, two friends join, draw, everyone gets a different person', async ({ browser }) => {
  const ada = await phone(browser), bo = await phone(browser), cy = await phone(browser);
  await ada.goto('/'); await shot(ada, '01-home'); await noSideways(ada);
  const { join: link, own } = await create(ada);
  await shot(ada, '02-created'); await noSideways(ada);

  await bo.goto(link); await expect(bo.getByRole('heading', { name: 'Office party' })).toBeVisible(); await shot(bo, '03-join');
  const boCode = await join(bo, link, 'Bo');
  await shot(bo, '04-joined-code');
  await bo.getByRole('button', { name: "I've saved it" }).click(); await shot(bo, '05-waiting');

  await ada.goto(own);
  await expect(ada.getByRole('button', { name: 'Draw names' })).toBeDisabled(); await shot(ada, '06-organizer-short');
  await cy.goto(link); await cy.getByLabel('Your name').first().fill('  bO ');
  await cy.getByRole('button', { name: 'Join the group' }).click();
  await expect(cy.getByText(/Add an initial/)).toBeVisible(); await shot(cy, '07-name-taken');
  await join(cy, link, 'Cy');

  await ada.getByRole('button', { name: 'Check for new people' }).click();
  await expect(ada.getByText('Ada (organizer)')).toBeVisible();
  await ada.getByRole('button', { name: 'Draw names' }).click();
  await expect(ada.getByRole('dialog')).toContainText('cannot be undone');
  await expect(ada.getByRole('button', { name: 'Not yet' })).toBeFocused();
  await ada.keyboard.press('Escape');
  await expect(ada.getByRole('dialog')).toHaveCount(0);
  await expect(ada.getByRole('button', { name: 'Draw names' })).toBeFocused();
  await ada.keyboard.press('Enter');
  await ada.screenshot({ path: 'test-results/screens/08-confirm.png' });
  const seen: string[] = [];
  ada.on('response', async (r) => { if (r.url().includes('/rpc/')) seen.push(r.url() + (await r.text().catch(() => ''))); });
  await ada.getByRole('button', { name: 'Draw now' }).click();
  await expect(ada.getByRole('heading', { name: 'Names are drawn' })).toBeVisible(); await shot(ada, '09-organizer-drawn');
  // the organizer's page never receives a match or a wishlist
  expect(seen.join()).toContain('/draw'); expect(seen.join()).not.toMatch(/Hint of|giftee|receiver/);

  const got: Record<string, string> = {};
  await ada.getByRole('link', { name: 'See who you got' }).click();
  await bo.reload(); await shot(bo, '10-sealed');
  await cy.reload();
  for (const [me, p] of [['Ada', ada], ['Bo', bo], ['Cy', cy]] as const) {
    got[me] = await giftee(p);
    expect(got[me]).not.toBe(me);
    await expect(p.getByText(`Hint of ${got[me]}`)).toBeVisible();
    await noSideways(p);
  }
  await bo.waitForTimeout(1000); await shot(bo, '11-revealed');
  expect(new Set(Object.values(got)).size).toBe(3);

  const [file] = await Promise.all([bo.waitForEvent('download'), bo.getByRole('button', { name: 'Add to calendar' }).click()]);
  const ics = (await (await file.createReadStream()).toArray()).join('');
  expect(ics).toContain('BEGIN:VEVENT'); expect(ics).not.toContain(got.Bo + '\r'); expect(ics).not.toContain('/o/');

  // a new phone: no match without the code, the same match with it
  const lost = await phone(browser);
  await lost.goto(link);
  await expect(lost.getByRole('heading', { name: 'The draw is done' })).toBeVisible(); await shot(lost, '12-lost-access');
  await lost.getByLabel('Your name').fill('Bo');
  await lost.getByLabel('Recovery code').fill('WRONG222');
  await lost.getByRole('button', { name: 'Get back in' }).click();
  await expect(lost.getByText("That name and code don't match.")).toBeVisible();
  await lost.getByLabel('Recovery code').fill(boCode.toLowerCase());
  await lost.getByRole('button', { name: 'Get back in' }).click();
  expect(await giftee(lost)).toBe(got.Bo);
  await bo.reload(); expect(await giftee(bo)).toBe(got.Bo);

  const stranger = await phone(browser);
  await stranger.goto(own.replace(/[0-9a-f]{64}$/, 'a'.repeat(64)));
  await expect(stranger.getByRole('heading', { name: "We can't find this group" })).toBeVisible(); await shot(stranger, '13-not-found');
});

test('someone removed while waiting is told, and can come back', async ({ browser }) => {
  const ada = await phone(browser), bo = await phone(browser);
  const g = await create(ada, 'Book club', 'Ada', false);
  await join(bo, g.join, 'Bo');
  await ada.goto(g.own);
  await ada.getByRole('button', { name: 'Remove Bo' }).click();
  await ada.getByRole('dialog').getByRole('button', { name: 'Remove' }).click();
  await expect(ada.getByText('Bo was removed.')).toBeVisible();
  await bo.getByRole('button', { name: 'Check for the draw' }).click();
  await expect(bo.getByText(/not in this group any more/)).toBeVisible(); await shot(bo, '14-removed');
  await join(bo, g.join, 'Bo');
});

test('an ended group says so to the people who were in it', async ({ browser }) => {
  const p = await phone(browser);
  await p.addInitScript(() => localStorage.setItem('secret-santa:gone234567', '{"member":"x"}'));
  await p.goto('/#/g/gone234567');
  await expect(p.getByRole('heading', { name: 'This group has ended' })).toBeVisible(); await shot(p, '15-ended');
});

test('long names, emoji and a 320px screen with animation turned off', async ({ browser }) => {
  const small = { viewport: { width: 320, height: 640 }, reducedMotion: 'reduce' as const };
  const a = await phone(browser, small), b = await phone(browser, small), c = await phone(browser, small);
  const long = 'W'.repeat(30), emoji = '🎁'.repeat(30);
  const g = await create(a, 'M'.repeat(60), long);
  await noSideways(a);
  await join(b, g.join, emoji, 'x'.repeat(140)); await noSideways(b);
  await join(c, g.join, 'Bartholomew Featherstonehaugh', 'y'.repeat(140));
  await a.goto(g.own); await expect(a.getByRole('button', { name: 'Draw names' })).toBeEnabled(); await noSideways(a);
  await a.getByRole('button', { name: 'Draw names' }).click(); await a.getByRole('button', { name: 'Draw now' }).click();
  await expect(a.getByRole('heading', { name: 'Names are drawn' })).toBeVisible();
  for (const p of [b, c]) {
    await p.goto(g.join); await p.reload();
    await giftee(p); await noSideways(p);
    expect(await p.evaluate(() => document.getAnimations().length)).toBe(0);
  }
  await shot(b, '16-small-long');
});

test('works for the visit when storage is blocked, and says so', async ({ browser }) => {
  const p = await phone(browser);
  await p.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('blocked', 'SecurityError'); } }));
  await create(p, 'Blocked', 'Ada', false);
  await expect(p.getByText(/won't remember you/)).toBeVisible();
});

test('a join whose answer is lost on the way back is still one person', async ({ browser }) => {
  const ada = await phone(browser);
  const g = await create(ada, 'Patchy signal', 'Ada', false);
  const c = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const bo = await c.newPage(); // not strict: the dropped connection logs an error
  await bo.goto(g.join);
  await bo.getByLabel('Your name').first().fill('Bo');
  // the server hears the join; then the signal goes, so nothing gets back
  await bo.route('**/rpc/join_group', async (r) => { await r.fetch(); await r.abort(); });
  await bo.route('**/rpc/{get_group,reveal}', (r) => r.abort());
  await bo.getByRole('button', { name: 'Join the group' }).click();
  await expect(bo.getByText(/Couldn't connect/).first()).toBeVisible();
  await bo.unrouteAll();
  // they fix their name and try again
  await bo.getByLabel('Your name').first().fill('Bo B');
  await bo.getByRole('button', { name: 'Join the group' }).click();
  await expect(bo.getByText("You're in, Bo B")).toBeVisible();
  await expect(bo.locator('.people li')).toHaveText(['Ada', 'Bo B']);
  await expect(bo.locator('.code')).toBeVisible();
});
