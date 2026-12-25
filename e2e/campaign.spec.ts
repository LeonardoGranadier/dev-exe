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
const desktopIcons = (page: Page) => page.getByRole('navigation', { name: 'Ícones da área de trabalho' });
const taskbar = (page: Page) => page.locator('footer[aria-label="Barra de tarefas"]');
const windowOf = (page: Page, appId: string) => page.locator(`section[data-app="${appId}"]`);

async function termText(page: Page): Promise<string> {
  const text = await terminal(page).locator('.xterm-rows').innerText();
  return text.replace(/ /g, ' ');
}

async function expectTerminal(page: Page, pattern: RegExp | string) {
  await expect.poll(() => termText(page), { timeout: 15_000 }).toMatch(pattern);
}

async function bringToFront(page: Page, label: string) {
  const item = taskbar(page).getByRole('button', { name: new RegExp(`^${label}( \\(minimizado\\))?$`) });
  if ((await item.getAttribute('aria-pressed')) !== 'true') await item.click();
}

async function run(page: Page, command: string) {
  await bringToFront(page, 'Terminal');
  await terminal(page).click();
  await page.keyboard.type(command);
  await page.keyboard.press('Enter');
}

async function openApp(page: Page, label: string) {
  await desktopIcons(page).getByRole('button', { name: label, exact: true }).dblclick({ position: { x: 8, y: 8 } });
}

async function xp(page: Page): Promise<number> {
  const label = await page.getByLabel(/pontos de experiência/).first().getAttribute('aria-label');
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
  test('loads cleanly with taskbar, clock and welcome email', async ({ page }) => {
    const w = await open(page);
    await expect(taskbar(page).getByRole('button', { name: 'Terminal', exact: true })).toBeVisible();
    await expect(taskbar(page).getByRole('button', { name: 'Email', exact: true })).toBeVisible();
    await expect(taskbar(page).getByLabel(/pontos de experiência/).first()).toHaveText('0 XP');
    await expect(taskbar(page).locator('time')).toHaveText(/\d{2}:\d{2}/);
    await expect(windowOf(page, 'email').getByText(/Bem-vindo à Loja Ágil/)).toBeVisible();

    await page.screenshot({ path: '/tmp/devexe-shots/desktop-1280x800.png' });
    assertClean(w);
  });

  test('start menu opens and closes with Escape', async ({ page }) => {
    const w = await open(page);
    const start = taskbar(page).getByRole('button', { name: 'Iniciar', exact: true });
    await start.click();
    await expect(page.getByRole('menu', { name: 'Menu Iniciar' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('menu', { name: 'Menu Iniciar' })).toHaveCount(0);
    assertClean(w);
  });

  test('settings: sound and ambient music preferences survive a reload', async ({ page }) => {
    const w = await open(page);
    await openApp(page, 'Configurações');
    const settings = windowOf(page, 'settings');
    await settings.getByRole('button', { name: /^Sons/ }).click();
    await settings.getByRole('button', { name: /^Música ambiente/ }).click();
    await expect(settings.getByRole('button', { name: /^Música ambiente/ })).toHaveAttribute('aria-pressed', 'true');

    await page.reload();
    await expect(terminal(page).locator('.xterm-rows')).toBeVisible({ timeout: 30_000 });
    await openApp(page, 'Configurações');
    await expect(windowOf(page, 'settings').getByRole('button', { name: /^Música ambiente/ })).toHaveAttribute('aria-pressed', 'true');
    assertClean(w);
  });

  test('terminal with sounds on: a failing command prints its error and the prompt returns', async ({ page }) => {
    const w = await open(page);
    await openApp(page, 'Configurações');
    await windowOf(page, 'settings').getByRole('button', { name: /^Sons/ }).click();
    await run(page, 'cd pasta-que-nao-existe');
    await expectTerminal(page, /Arquivo ou diretório inexistente/);
    await run(page, 'pwd');
    await expectTerminal(page, /^\/home\/dev\s*$/m);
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
    await bringToFront(page, 'Terminal');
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
    await openApp(page, 'Gerenciador de Tarefas');
    const manager = windowOf(page, 'taskmanager');
    await manager.getByRole('tab', { name: 'Missões' }).click();
    const card = manager.getByRole('tabpanel').getByRole('listitem').filter({ hasText: 'Primeiro dia na empresa' }).first();
    await expect(card).toContainText('em andamento');

    await run(page, 'cd loja');
    await run(page, 'mkdir src');

    await expect(card).toContainText('concluída');
    await expect.poll(() => xp(page)).toBeGreaterThanOrEqual(before + 40);
    const next = manager.getByRole('tabpanel').getByRole('listitem').filter({ hasText: 'Organizando o projeto' }).first();
    await expect(next).toContainText('em andamento');

    await bringToFront(page, 'Gerenciador de Tarefas');
    await manager.getByRole('tab', { name: 'Carreira' }).click();
    const career = manager.getByRole('tabpanel');
    const balance = career.locator('dt', { hasText: 'Saldo' }).locator('xpath=following-sibling::dd');
    await expect(career).toContainText('Estagiário');
    await expect(balance).toHaveText(/R\$\s*300,00/);
    await career.getByRole('button', { name: 'Comprar' }).first().click();
    await expect(career.getByText('Instalado')).toBeVisible();
    await expect(balance).toHaveText(/R\$\s*150,00/);

    const tabsFit = await manager.getByRole('tablist', { name: 'Painéis' }).evaluate((el) => el.scrollWidth <= el.clientWidth);
    expect(tabsFit).toBe(true);

    await page.screenshot({ path: '/tmp/devexe-shots/desktop-after-m1.png' });
    assertClean(w);
  });

  test('chapter 1 opens with the team message and closes with its outro', async ({ page }) => {
    const w = await open(page);
    await openApp(page, 'Email');
    await expect(page.getByText('Seja bem-vindo à Loja Ágil.')).toBeVisible();

    await run(page, 'cd loja');
    await run(page, 'mkdir src');
    await run(page, 'mkdir docs');
    await run(page, `echo 'const nomeDaLoja = "Loja Ágil";' > src/loja.js`);
    await run(page, 'git init');
    await run(page, 'git add .');
    await run(page, 'git commit -m "primeiro commit"');
    await run(page, 'git remote add origin /home/dev/servidor/loja.git');
    await run(page, 'git push -u origin main');
    await run(page, `echo '## Como rodar' >> README.md`);
    await run(page, 'git add README.md');
    await run(page, 'git commit -m "docs: como rodar"');

    await expect(page.getByText('Primeiro dia concluído.')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('region', { name: 'Email' }).getByText('Chegou a hora de trabalhar em')).toBeVisible();
    assertClean(w);
  });

  test('switching to sandbox and back', async ({ page }) => {
    const w = await open(page);
    await openApp(page, 'Configurações');
    const modes = windowOf(page, 'settings').getByRole('group', { name: 'Modo de jogo' });
    await modes.getByRole('button', { name: 'Sandbox' }).click();
    await expect(modes.getByRole('button', { name: 'Sandbox' })).toHaveAttribute('aria-pressed', 'true');
    await expectTerminal(page, /Modo sandbox/);
    await run(page, 'mkdir brinquedo');

    await openApp(page, 'Editor de Código');
    const explorer = windowOf(page, 'editor').getByRole('navigation', { name: 'Explorador de arquivos' });
    await expect(explorer.getByText('brinquedo')).toBeVisible();

    await openApp(page, 'Configurações');
    await modes.getByRole('button', { name: 'Campanha' }).click();
    await expect(modes.getByRole('button', { name: 'Campanha' })).toHaveAttribute('aria-pressed', 'true');
    await expectTerminal(page, /Modo campanha/);
    await expect(explorer.getByText('loja')).toBeVisible();
    await expect(explorer.getByText('brinquedo')).toHaveCount(0);
    assertClean(w);
  });

  test('window controls: minimize keeps state, drag, maximize, close', async ({ page }) => {
    const w = await open(page);
    await run(page, 'pwd');
    await expectTerminal(page, /^\/home\/dev\s*$/m);

    const term = windowOf(page, 'terminal');
    await term.getByRole('button', { name: 'Minimizar' }).click();
    await expect(term).toBeHidden();
    await bringToFront(page, 'Terminal');
    await expect(term).toBeVisible();
    await expectTerminal(page, /^\/home\/dev\s*$/m);

    const before = await term.boundingBox();
    const grip = await term.locator('.dx-titlebar').boundingBox();
    expect(before && grip).toBeTruthy();
    const gy = grip!.y + grip!.height / 2;
    await page.mouse.move(grip!.x + 40, gy);
    await page.mouse.down();
    await page.mouse.move(grip!.x + 140, gy + 60, { steps: 6 });
    await page.mouse.up();
    const dragged = await term.boundingBox();
    expect(dragged!.x).toBeGreaterThan(before!.x + 80);
    expect(dragged!.y).toBeGreaterThan(before!.y + 40);

    await term.getByRole('button', { name: 'Maximizar' }).click();
    const maxed = await term.boundingBox();
    expect(maxed!.x).toBeLessThanOrEqual(1);
    expect(maxed!.width).toBeGreaterThanOrEqual(1270);
    await term.getByRole('button', { name: 'Restaurar' }).click();
    const restored = await term.boundingBox();
    expect(restored!.width).toBeLessThan(maxed!.width);

    await term.getByRole('button', { name: 'Fechar' }).click();
    await expect(term).toHaveCount(0);
    await expect(taskbar(page).getByRole('button', { name: /^Terminal/ })).toHaveCount(0);
    assertClean(w);
  });

  test('editor opens a file from the explorer (Monaco served locally)', async ({ page }) => {
    const w = await open(page);
    await openApp(page, 'Editor de Código');
    const editorWindow = windowOf(page, 'editor');
    await editorWindow.getByRole('navigation', { name: 'Explorador de arquivos' }).getByRole('button', { name: 'README.md' }).click();
    const editor = page.locator('.monaco-editor .view-lines');
    await expect(editor).toBeVisible({ timeout: 30_000 });
    await expect(editor).toContainText('Loja Ágil', { timeout: 30_000 });
    await expect(editorWindow.getByRole('tab', { name: /README\.md/ })).toBeVisible();

    // Campaign files must not linger as broken tabs in the sandbox world.
    await openApp(page, 'Configurações');
    const modes = windowOf(page, 'settings').getByRole('group', { name: 'Modo de jogo' });
    await modes.getByRole('button', { name: 'Sandbox' }).click();
    await expect(editorWindow.getByRole('tab', { name: /README\.md/ })).toHaveCount(0);
    await expect(page.getByText(/não existe mais no disco/)).toHaveCount(0);
    await modes.getByRole('button', { name: 'Campanha' }).click();
    assertClean(w);
  });
  test('browser: address bar, links, back and forward, unknown page', async ({ page }) => {
    const w = await open(page);
    await windowOf(page, 'terminal').getByRole('button', { name: 'Minimizar' }).click();
    await openApp(page, 'Navegador');
    const win = windowOf(page, 'browser');
    const address = win.getByTestId('browser-address');
    const content = win.getByTestId('browser-page');
    await expect(content.getByRole('heading', { name: 'DEV.EXE — Início' })).toBeVisible();

    await content.getByRole('button', { name: 'Guia rápido de Git' }).click();
    await expect(address).toHaveValue('devexe.local/docs/git');
    await expect(content.getByRole('heading', { name: 'Guia rápido de Git' })).toBeVisible();

    await win.getByRole('button', { name: '← Voltar' }).click();
    await expect(address).toHaveValue('devexe.local');
    await win.getByRole('button', { name: 'Avançar →' }).click();
    await expect(address).toHaveValue('devexe.local/docs/git');

    await address.fill('https://devexe.local/nao-existe');
    await address.press('Enter');
    await expect(content.getByRole('heading', { name: 'Página não encontrada' })).toBeVisible();
    await expect(address).toHaveValue('devexe.local/nao-existe');
    assertClean(w);
  });

  test('browser: snippet is copied to the editor and opened as a tab', async ({ page }) => {
    const w = await open(page);
    await windowOf(page, 'terminal').getByRole('button', { name: 'Minimizar' }).click();
    await openApp(page, 'Navegador');
    const win = windowOf(page, 'browser');
    await win.getByTestId('browser-page').getByRole('button', { name: 'Guia rápido de Git' }).click();
    await win.getByRole('button', { name: 'Copiar para o editor' }).click();

    const editorWindow = windowOf(page, 'editor');
    await expect(editorWindow.getByRole('tab', { name: /fluxo-git\.sh/ })).toBeVisible();
    await expect(editorWindow.locator('.monaco-editor .view-lines')).toContainText('git commit', { timeout: 30_000 });
    assertClean(w);
  });

  test('editor shows the git state of the open file as it changes', async ({ page }) => {
    const w = await open(page);
    await run(page, 'mkdir ensaio');
    await run(page, 'cd ensaio');
    await run(page, 'git init');
    await run(page, 'touch a.txt');
    await run(page, 'code a.txt');
    await expectTerminal(page, /ensaio \((main|master)\)\$/);
    await openApp(page, 'Editor de Código');
    const editorWindow = windowOf(page, 'editor');
    await expect(editorWindow.getByText('não rastreado', { exact: true })).toBeVisible();

    await run(page, 'git add a.txt');
    await expect(editorWindow.getByText('modificado', { exact: true })).toBeVisible();
    await run(page, 'git commit -m "primeiro"');
    await expect(editorWindow.getByText('commitado', { exact: true })).toBeVisible();
    assertClean(w);
  });
});

test.describe('mobile 390px', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: false, hasTouch: true });

  test('maximized windows fit without horizontal overflow', async ({ page }) => {
    const w = await open(page);
    const overflow = await page.evaluate(() => ({
      scroll: document.documentElement.scrollWidth,
      client: document.documentElement.clientWidth,
    }));
    expect(overflow.scroll).toBeLessThanOrEqual(overflow.client);

    const term = await terminal(page).boundingBox();
    expect(term).toBeTruthy();
    expect(term!.height).toBeGreaterThan(120);
    const clock = await taskbar(page).locator('time').boundingBox();
    expect(clock!.x + clock!.width).toBeLessThanOrEqual(390);

    await run(page, 'pwd');
    await expectTerminal(page, /^\/home\/dev\s*$/m);

    // Minimize the maximized terminal so the desktop icons are reachable, then open the editor.
    await windowOf(page, 'terminal').getByRole('button', { name: 'Minimizar' }).click();
    await openApp(page, 'Editor de Código');
    await windowOf(page, 'editor').getByRole('navigation', { name: 'Explorador de arquivos' }).getByRole('button', { name: 'README.md' }).click();
    await expect(page.locator('.monaco-editor .view-lines')).toContainText('Loja Ágil', { timeout: 30_000 });

    const after = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
    expect(after).toBe(true);
    await page.screenshot({ path: '/tmp/devexe-shots/mobile-390.png' });
    assertClean(w);
  });
});
