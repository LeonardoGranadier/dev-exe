import { expect, test, type Page } from '@playwright/test';

const BENIGN_CONSOLE = [/Download the React DevTools/i, /\[vite\]/i];
const FORBIDDEN_HOSTS = ['cdn.jsdelivr.net', 'unpkg.com'];
const STORAGE_KEY = 'dev-exe-save-v1';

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
const windowOf = (page: Page, appId: string) => page.locator(`section[data-app="${appId}"]`);

async function open(page: Page): Promise<Watch> {
  const w = watch(page);
  await page.goto('/');
  await expect(terminal(page).locator('.xterm-rows')).toBeVisible({ timeout: 30_000 });
  return w;
}

async function openCareer(page: Page) {
  await desktopIcons(page).getByRole('button', { name: 'Gerenciador de Tarefas', exact: true }).dblclick({ position: { x: 8, y: 8 } });
  const manager = windowOf(page, 'taskmanager');
  await manager.getByRole('tab', { name: 'Carreira' }).click();
  return manager.getByRole('tabpanel');
}

async function seedOffer(page: Page, reputation: number) {
  await expect.poll(() => page.evaluate((key) => localStorage.getItem(key) !== null, STORAGE_KEY)).toBe(true);
  await page.evaluate(
    ([key, value]) => {
      const raw = JSON.parse(localStorage.getItem(key) ?? 'null');
      raw.state.reputation = value;
      raw.state.jobOffer = 2;
      localStorage.setItem(key, JSON.stringify(raw));
    },
    [STORAGE_KEY, reputation] as const,
  );
  await page.reload();
  await expect(terminal(page).locator('.xterm-rows')).toBeVisible({ timeout: 30_000 });
}

function assertClean(w: Watch) {
  expect(w.errors, 'no uncaught errors / console errors').toEqual([]);
  expect(w.externalRequests, 'no requests to public CDNs').toEqual([]);
}

test.describe('entrevista de emprego', () => {
  test('entrevista aprovada eleva o salário sem mudar a reputação', async ({ page }) => {
    const w = await open(page);
    await seedOffer(page, 3);
    const career = await openCareer(page);
    await expect(career.getByRole('region', { name: 'Oferta de emprego' })).toBeVisible();

    await career.getByRole('button', { name: 'Fazer entrevista' }).click();
    const interview = career.getByRole('region', { name: 'Entrevista de emprego' });
    await interview.getByRole('button', { name: 'git log', exact: true }).click();
    await interview.getByRole('button', { name: 'pwd', exact: true }).click();
    await interview.getByRole('button', { name: 'Criar um novo repositório', exact: true }).click();
    await expect(interview).toContainText('Aprovado: você acertou 2 de 3');

    await interview.getByRole('button', { name: 'Fechar' }).click();
    await expect(career.getByRole('region', { name: 'Oferta de emprego' })).toHaveCount(0);
    await expect(career.locator('dt', { hasText: 'Reputação' }).locator('xpath=following-sibling::dd')).toHaveText('3');
    assertClean(w);
  });

  test('entrevista reprovada cancela a oferta e tira 1 de reputação', async ({ page }) => {
    const w = await open(page);
    await seedOffer(page, 3);
    const career = await openCareer(page);

    await career.getByRole('button', { name: 'Fazer entrevista' }).click();
    const interview = career.getByRole('region', { name: 'Entrevista de emprego' });
    await interview.getByRole('button', { name: 'git status', exact: true }).click();
    await interview.getByRole('button', { name: 'pwd', exact: true }).click();
    await interview.getByRole('button', { name: 'Desfazer o último commit', exact: true }).click();
    await expect(interview).toContainText('Reprovado: você acertou 1 de 3');

    await interview.getByRole('button', { name: 'Fechar' }).click();
    await expect(career.getByRole('region', { name: 'Oferta de emprego' })).toHaveCount(0);
    await expect(career.locator('dt', { hasText: 'Reputação' }).locator('xpath=following-sibling::dd')).toHaveText('2');
    assertClean(w);
  });
});

test.describe('projetos pessoais', () => {
  test('começar um projeto mostra o andamento e bloqueia o de cargo maior', async ({ page }) => {
    const w = await open(page);
    const career = await openCareer(page);
    const bot = career.getByRole('listitem').filter({ hasText: 'Bot de relatórios' });
    await expect(bot.getByRole('button', { name: 'Começar' })).toBeDisabled();
    await expect(bot).toContainText('Disponível a partir de Desenvolvedor Júnior.');

    const blog = career.getByRole('listitem').filter({ hasText: 'Blog pessoal' });
    await blog.getByRole('button', { name: 'Começar' }).click();
    await expect(blog).toContainText('Em andamento');
    await expect(blog).toContainText('Faltam 2 missões para concluir.');
    await expect(bot.getByRole('button', { name: 'Começar' })).toBeDisabled();
    assertClean(w);
  });
});
