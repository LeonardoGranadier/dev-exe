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

async function expectTerminal(page: Page, pattern: RegExp | string) {
  await expect
    .poll(async () => (await terminal(page).locator('.xterm-rows').innerText()).replace(/ /g, ' '), { timeout: 15_000 })
    .toMatch(pattern);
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

async function bringToFront(page: Page, label: string) {
  const item = taskbar(page).getByRole('button', { name: new RegExp(`^${label}( \\(minimizado\\))?$`) });
  if ((await item.getAttribute('aria-pressed')) !== 'true') await item.click();
}

async function run(page: Page, command: string) {
  await bringToFront(page, 'Terminal');
  await terminal(page).click();
  await page.keyboard.type(command);
  await page.keyboard.press('Enter');
  await expectTerminal(page, /dev@[^\n]*\$/);
}

async function openApp(page: Page, label: string) {
  await desktopIcons(page).getByRole('button', { name: label, exact: true }).dblclick({ position: { x: 8, y: 8 } });
}

test.describe('apps Meu Computador, Gerenciador de Arquivos e Lixeira', () => {
  test('ícones e menu Iniciar não mostram mais os apps como em breve', async ({ page }) => {
    const w = await open(page);
    for (const label of ['Meu Computador', 'Gerenciador de Arquivos', 'Lixeira']) {
      await expect(desktopIcons(page).getByRole('button', { name: label, exact: true })).toBeVisible();
    }
    await taskbar(page).getByRole('button', { name: 'Iniciar', exact: true }).click();
    await expect(page.getByRole('menu', { name: 'Menu Iniciar' }).getByText('em breve')).toHaveCount(0);
    await page.keyboard.press('Escape');
    assertClean(w);
  });

  test('Meu Computador abre a pasta pessoal e a lixeira', async ({ page }) => {
    const w = await open(page);
    await openApp(page, 'Meu Computador');
    const computer = windowOf(page, 'computer');
    await expect(computer.getByRole('heading', { name: 'Meu Computador' })).toBeVisible();
    await expect(computer.getByText('/home/dev')).toBeVisible();

    await computer.getByRole('button', { name: 'Abrir pasta pessoal' }).click();
    await expect(windowOf(page, 'files').getByRole('listbox', { name: 'Itens da pasta' })).toBeVisible();

    await bringToFront(page, 'Meu Computador');
    await windowOf(page, 'computer').getByRole('button', { name: 'Abrir lixeira' }).click();
    await expect(windowOf(page, 'trash').getByText('A lixeira está vazia.')).toBeVisible();
    assertClean(w);
  });

  test('arquivo vai para a lixeira e volta com Restaurar', async ({ page }) => {
    const w = await open(page);
    await run(page, 'touch ~/rascunho.txt');

    await openApp(page, 'Gerenciador de Arquivos');
    const files = windowOf(page, 'files');
    const draft = files.getByRole('option', { name: /rascunho\.txt/ });
    await expect(draft).toBeVisible();
    await draft.click();
    await files.getByRole('button', { name: 'Enviar para a lixeira' }).click();
    await expect(files.getByRole('option', { name: /rascunho\.txt/ })).toHaveCount(0);

    await openApp(page, 'Lixeira');
    const trash = windowOf(page, 'trash');
    await trash.getByRole('option', { name: /rascunho\.txt/ }).click();
    await trash.getByRole('button', { name: 'Restaurar', exact: true }).click();
    await expect(trash.getByText('A lixeira está vazia.')).toBeVisible();

    await taskbar(page).getByRole('button', { name: 'Gerenciador de Arquivos', exact: true }).click();
    await expect(windowOf(page, 'files').getByRole('option', { name: /rascunho\.txt/ })).toBeVisible();
    assertClean(w);
  });

  test('pasta nova aparece na lista e nome repetido é recusado', async ({ page }) => {
    const w = await open(page);
    await openApp(page, 'Gerenciador de Arquivos');
    const files = windowOf(page, 'files');

    await files.getByRole('button', { name: 'Nova pasta' }).click();
    await files.getByLabel('Nome da nova pasta').fill('loja');
    await files.getByRole('button', { name: 'Criar', exact: true }).click();
    await expect(files.getByRole('alert')).toHaveText('Já existe um item com esse nome.');

    await files.getByLabel('Nome da nova pasta').fill('projetos-2015');
    await files.getByRole('button', { name: 'Criar', exact: true }).click();
    await expect(files.getByRole('option', { name: /projetos-2015/ })).toBeVisible();
    assertClean(w);
  });

  test('abrir arquivo no editor a partir do gerenciador', async ({ page }) => {
    const w = await open(page);
    await run(page, 'touch ~/anotacoes.md');

    await openApp(page, 'Gerenciador de Arquivos');
    const files = windowOf(page, 'files');
    await files.getByRole('option', { name: /anotacoes\.md/ }).click();
    await files.getByRole('button', { name: 'Abrir no editor' }).click();
    await expect(windowOf(page, 'editor')).toBeVisible();
    assertClean(w);
  });
});
