import { expect, test, type Page } from '@playwright/test';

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
const app = (page: Page) => windowOf(page, 'github');
const repoTabs = (page: Page) => app(page).getByRole('navigation', { name: 'Seções do repositório' });

async function expectTerminal(page: Page, pattern: RegExp | string) {
  await expect
    .poll(async () => (await terminal(page).locator('.xterm-rows').innerText()).replace(/ /g, ' '), { timeout: 15_000 })
    .toMatch(pattern);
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

async function createAccount(page: Page, username: string, displayName: string) {
  const win = app(page);
  await win.getByLabel('Nome de usuário').fill(username);
  await win.getByLabel('Seu nome').fill(displayName);
  await win.getByRole('button', { name: 'Criar conta', exact: true }).click();
  await expect(win.getByText(`@${username}`)).toBeVisible();
}

test.describe('GitHub simulado', () => {
  test('cria conta, valida o nome do repositório, favorita e abre uma issue', async ({ page }) => {
    const w = await open(page);
    await openApp(page, 'GitHub');
    await expect(app(page).getByRole('heading', { name: 'GitHub' })).toBeVisible();
    await createAccount(page, 'ana', 'Ana');

    await app(page).getByLabel('Nome do repositório').fill('Loja Ágil');
    await app(page).getByRole('button', { name: 'Criar repositório' }).click();
    await expect(app(page).getByRole('alert')).toContainText('nome de repositório inválido');

    await app(page).getByLabel('Nome do repositório').fill('loja');
    await app(page).getByLabel('Descrição do repositório').fill('vendas');
    await app(page).getByRole('button', { name: 'Criar repositório' }).click();
    await app(page).getByRole('button', { name: /ana\/loja/ }).click();
    await expect(app(page).getByText('Este repositório ainda está vazio')).toBeVisible();

    await app(page).getByRole('button', { name: /Favoritar/ }).click();
    await expect(app(page).getByRole('button', { name: /Favoritado · 1/ })).toBeVisible();

    await repoTabs(page).getByRole('button', { name: /^Issues/ }).click();
    await app(page).getByRole('button', { name: 'Nova issue' }).click();
    await app(page).getByLabel('Título da issue').fill('Bug no carrinho');
    await app(page).getByRole('button', { name: 'Abrir issue' }).click();
    await expect(app(page).getByRole('button', { name: /#1 Bug no carrinho/ })).toBeVisible();
    assertClean(w);
  });

  test('git push publica o código e o pull request é mesclado pelo app', async ({ page }) => {
    const w = await open(page);
    await openApp(page, 'GitHub');
    await createAccount(page, 'ana', 'Ana');
    await app(page).getByLabel('Nome do repositório').fill('loja');
    await app(page).getByRole('button', { name: 'Criar repositório' }).click();
    await app(page).getByRole('button', { name: /ana\/loja/ }).click();

    await run(page, 'mkdir projeto-ana && cd projeto-ana && git init && echo ana > README.md && git add . && git commit -m inicial');
    await run(page, 'git remote add origin https://github.devexe.local/ana/loja.git && git push -u origin main');
    await bringToFront(page, 'GitHub');
    await expect(app(page).getByRole('button', { name: 'README.md', exact: true })).toBeVisible();

    await run(page, 'git checkout -b feat && echo novo > b.txt && git add . && git commit -m "adiciona b"');
    await run(page, 'git push -u origin feat');
    await bringToFront(page, 'GitHub');

    await repoTabs(page).getByRole('button', { name: /^Pull requests/ }).click();
    await app(page).getByRole('button', { name: 'Novo pull request' }).click();
    await app(page).getByLabel('Branch com as mudanças').selectOption('feat');
    await app(page).getByLabel('Título do pull request').fill('Adiciona b');
    await app(page).getByRole('button', { name: 'Abrir pull request' }).click();
    await app(page).getByRole('button', { name: /#1 Adiciona b/ }).click();
    await expect(app(page).getByText('Pronto para mesclar.')).toBeVisible();
    await app(page).getByRole('button', { name: 'Mesclar', exact: true }).click();
    await expect(app(page).getByText(/Mesclado em/)).toBeVisible();
    assertClean(w);
  });
});

test.describe('mobile 390px', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: false, hasTouch: true });

  test('o app GitHub cabe na tela e cria a conta', async ({ page }) => {
    const w = await open(page);
    await windowOf(page, 'terminal').getByRole('button', { name: 'Minimizar' }).click();
    await openApp(page, 'GitHub');
    await createAccount(page, 'ana', 'Ana');
    await expect(app(page).getByRole('button', { name: 'Criar repositório' })).toBeVisible();
    const fits = await page.evaluate(
      () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    );
    expect(fits).toBe(true);
    assertClean(w);
  });
});
