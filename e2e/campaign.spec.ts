import { expect, test, type Page } from '@playwright/test';

/**
 * Console messages that are known to be harmless. Keep this list short and explicit.
 * - Vite / React DevTools dev-only banners.
 */
const BENIGN_CONSOLE = [/Download the React DevTools/i, /\[vite\]/i];

const FORBIDDEN_HOSTS = ['cdn.jsdelivr.net', 'unpkg.com'];

interface Watch {
  errors: string[];
  externalRequests: string[];
}

function watch(page: Page): Watch {
  const w: Watch = { errors: [], externalRequests: [] };
  page.on('pageerror', (err) => w.errors.push(`pageerror: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    const text = msg.text();
    if (BENIGN_CONSOLE.some((re) => re.test(text))) return;
    w.errors.push(`console.error: ${text}`);
  });
  page.on('request', (req) => {
    const url = req.url();
    if (FORBIDDEN_HOSTS.some((h) => url.includes(h))) w.externalRequests.push(url);
  });
  return w;
}

const terminal = (page: Page) => page.getByTestId('terminal');

async function termText(page: Page): Promise<string> {
  const text = await terminal(page).locator('.xterm-rows').innerText();
  return text.replace(/ /g, ' ');
}

async function expectTerminal(page: Page, pattern: RegExp | string) {
  await expect.poll(() => termText(page), { timeout: 15_000 }).toMatch(pattern);
}

async function run(page: Page, command: string) {
  await terminal(page).click();
  await page.keyboard.type(command);
  await page.keyboard.press('Enter');
}

async function xp(page: Page): Promise<number> {
  const label = await page.getByLabel(/pontos de experiência/).getAttribute('aria-label');
  return Number(/(\d+)/.exec(label ?? '')?.[1] ?? NaN);
}

async function open(page: Page): Promise<Watch> {
  const w = watch(page);
  await page.goto('/');
  await expect(terminal(page).locator('.xterm-rows')).toBeVisible({ timeout: 30_000 });
  await expectTerminal(page, /dev@[^\n]*\$/);
  return w;
}

function assertClean(w: Watch) {
  expect(w.errors, 'no uncaught errors / console errors').toEqual([]);
  expect(w.externalRequests, 'no requests to public CDNs').toEqual([]);
}

test.describe('desktop golden path', () => {
  test('loads cleanly and shows HUD + briefing', async ({ page }) => {
    const w = await open(page);
    const header = page.getByRole('banner');
    await expect(header.getByText('DEV.EXE', { exact: true })).toBeVisible();
    await expect(header.getByText('Estagiário')).toBeVisible();
    await expect(header.getByText('0 XP', { exact: true })).toBeVisible();

    await page.getByRole('tab', { name: /Equipe/ }).click();
    const panel = page.getByRole('tabpanel');
    await expect(panel.getByText('Lívia').first()).toBeVisible();
    await expect(panel.getByText(/Bem-vindo à Loja Ágil/)).toBeVisible();

    await page.screenshot({ path: '/tmp/devexe-shots/desktop-1280x800.png' });
    assertClean(w);
  });

  test('terminal: pwd, help, tab completion', async ({ page }) => {
    const w = await open(page);
    await run(page, 'pwd');
    await expectTerminal(page, /^\/home\/dev\s*$/m);

    // xterm only renders the visible rows, so check the tail of the (long) help listing
    // and then `help git` for a specific command.
    await run(page, 'help');
    await expectTerminal(page, /help\s+lista os comandos/);
    await expectTerminal(page, /clear\s+limpa a tela/);
    await run(page, 'clear');
    await run(page, 'help ls');
    await expectTerminal(page, /\bls\b/);

    await run(page, 'clear');
    await terminal(page).click();
    await page.keyboard.type('gi');
    await page.keyboard.press('Tab');
    await expectTerminal(page, /\$ git\b/);
    await page.keyboard.press('Enter');
    assertClean(w);
  });

  test('mission 1 completes and grants XP', async ({ page }) => {
    const w = await open(page);
    const before = await xp(page);
    await page.getByRole('tab', { name: 'Missões' }).click();
    const card = page.getByRole('tabpanel').getByRole('listitem').filter({ hasText: 'Primeiro dia na empresa' }).first();
    await expect(card).toContainText('em andamento');

    await run(page, 'cd loja');
    await run(page, 'mkdir src');

    await expect(card).toContainText('concluída');
    await expect.poll(() => xp(page)).toBeGreaterThanOrEqual(before + 40);
    const next = page.getByRole('tabpanel').getByRole('listitem').filter({ hasText: 'Organizando o projeto' }).first();
    await expect(next).toContainText('em andamento');

    // With the unread badge on "Equipe", all side-panel tabs still fit without scrolling.
    const tabsFit = await page
      .getByRole('tablist', { name: 'Painéis' })
      .evaluate((el) => el.scrollWidth <= el.clientWidth);
    expect(tabsFit).toBe(true);

    await page.screenshot({ path: '/tmp/devexe-shots/desktop-after-m1.png' });
    assertClean(w);
  });

  test('switching to sandbox and back', async ({ page }) => {
    const w = await open(page);
    const modes = page.getByRole('group', { name: 'Modo de jogo' });
    await modes.getByRole('button', { name: 'Sandbox' }).click();
    await expect(modes.getByRole('button', { name: 'Sandbox' })).toHaveAttribute('aria-pressed', 'true');
    await expectTerminal(page, /Modo sandbox/);
    await expect(page.getByRole('tabpanel').getByText('Modo sandbox', { exact: true })).toBeVisible();
    await run(page, 'mkdir brinquedo');
    await expect(page.getByRole('navigation', { name: 'Explorador de arquivos' }).getByText('brinquedo')).toBeVisible();

    await modes.getByRole('button', { name: 'Campanha' }).click();
    await expect(modes.getByRole('button', { name: 'Campanha' })).toHaveAttribute('aria-pressed', 'true');
    await expectTerminal(page, /Modo campanha/);
    const explorer = page.getByRole('navigation', { name: 'Explorador de arquivos' });
    await expect(explorer.getByText('loja')).toBeVisible();
    await expect(explorer.getByText('brinquedo')).toHaveCount(0);
    await expect(page.getByRole('tabpanel').getByText('Primeiro dia na empresa', { exact: true })).toBeVisible();
    assertClean(w);
  });

  test('editor opens a file from the explorer (Monaco served locally)', async ({ page }) => {
    const w = await open(page);
    const explorer = page.getByRole('navigation', { name: 'Explorador de arquivos' });
    await explorer.getByRole('button', { name: 'README.md' }).click();
    const editor = page.locator('.monaco-editor .view-lines');
    await expect(editor).toBeVisible({ timeout: 30_000 });
    await expect(editor).toContainText('Loja Ágil', { timeout: 30_000 });
    await expect(page.getByRole('tab', { name: /README\.md/ })).toBeVisible();

    // Campaign files must not linger as broken tabs in the sandbox world.
    await page.getByRole('button', { name: 'Sandbox' }).click();
    await expect(page.getByRole('tab', { name: /README\.md/ })).toHaveCount(0);
    await expect(page.getByText(/não existe mais no disco/)).toHaveCount(0);
    await page.getByRole('button', { name: 'Campanha' }).click();
    assertClean(w);
  });
});

test.describe('mobile 390px', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: false, hasTouch: true });

  test('layout stacks without horizontal overflow', async ({ page }) => {
    const w = await open(page);
    const overflow = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      client: document.documentElement.clientWidth,
    }));
    expect(overflow.scroll).toBeLessThanOrEqual(overflow.client);

    const term = await terminal(page).boundingBox();
    const tabs = await page.getByRole('tablist', { name: 'Painéis' }).boundingBox();
    expect(term && tabs).toBeTruthy();
    expect(tabs!.y).toBeGreaterThan(term!.y);
    expect(term!.height).toBeGreaterThan(120);
    await expect(page.getByRole('banner').getByText('DEV.EXE', { exact: true })).toBeVisible();

    await run(page, 'pwd');
    await expectTerminal(page, /^\/home\/dev\s*$/m);

    // Open a file via the mobile "Arquivos" toggle.
    await page.getByRole('button', { name: 'Arquivos' }).click();
    await page.getByRole('navigation', { name: 'Explorador de arquivos' }).getByRole('button', { name: 'README.md' }).click();
    await expect(page.locator('.monaco-editor .view-lines')).toContainText('Loja Ágil', { timeout: 30_000 });

    const after = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
    expect(after).toBe(true);
    await page.getByRole('tab', { name: 'Terminal' }).click();
    await page.screenshot({ path: '/tmp/devexe-shots/mobile-390.png', fullPage: true });
    assertClean(w);
  });
});
