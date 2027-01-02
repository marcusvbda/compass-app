import { expect, type Page } from '@playwright/test';
import { addAccount, addToTeam, atHome, checkAccessibility, giveWorkspace, signIn, sql, test } from './support';

const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const search = (page: Page) => page.getByRole('textbox', { name: 'Buscar projeto ou pessoa' });
const lines = (page: Page) => page.getByRole('main').getByRole('listitem').getByRole('link');

/** Adds projects that end one after the other, each with a task of the person given. */
function addProjects(workspace: string, email: string, names: string[]) {
    const values = names.map((name, index) => `(${index}, '${name}')`).join(', ');
    sql(
        `with place as (select workspaces.id as workspace_id, members.id as member_id, members.user_id from workspaces ` +
            `join workspace_members members on members.workspace_id = workspaces.id join users on users.id = members.user_id ` +
            `where workspaces.name = '${workspace}' and users.email = '${email}'), ` +
            `meeting as (insert into meetings (workspace_id, user_id, creation_key, goal, title, status, round, question_limit, state, created_at, updated_at) ` +
            `select workspace_id, user_id, gen_random_uuid(), name, position, 'approved', 1, 9, '{}', now(), now() from place, (values ${values}) v(position, name) ` +
            `returning id, workspace_id, goal, title::int as position), ` +
            `project as (insert into projects (workspace_id, meeting_id, name, goal, starts_on, ends_on, created_at, updated_at) ` +
            `select workspace_id, id, goal, goal, current_date, current_date + 20 + position, now(), now() from meeting returning id, workspace_id), ` +
            `lane as (insert into project_columns (workspace_id, project_id, place, name, created_at, updated_at) select workspace_id, id, 'todo', 'A fazer', now(), now() from project returning id, workspace_id, project_id) ` +
            `insert into tasks (workspace_id, project_id, column_id, member_id, title, starts_on, ends_on, position, created_at, updated_at) ` +
            `select lane.workspace_id, project_id, lane.id, member_id, 'Separar as fotos', current_date - 1, current_date + 12, 0, now(), now() from lane, place`,
    );
}

function studio(tag: string) {
    sql('delete from cache');
    const workspace = `Estudio ${tag} ${Date.now()}`;
    const ana = addAccount('Ana Dona', `list-owner-${tag}`);
    const caio = addAccount('Caio Lima', `list-operator-${tag}`);
    giveWorkspace(ana.email, workspace);
    addToTeam(caio.email, workspace);

    return { workspace, ana, caio };
}

async function open(page: Page, account: { email: string; password: string }) {
    await page.goto('/login');
    await signIn(page, account);
    await atHome(page);
    await page.goto('/projects');
}

for (const [name, size] of [
    ['a computer', { width: 1440, height: 900 }],
    ['a phone', { width: 390, height: 844 }],
] as const) {
    test(`the search is as it was after a project, on ${name}`, async ({ page }) => {
        await page.setViewportSize(size);
        const { workspace, ana, caio } = studio(`back-${size.width}`);
        addProjects(workspace, ana.email, ['Vitrine', 'Catalogo', 'Loja', 'Embalagem', 'Feira']);
        addProjects(workspace, caio.email, ['Almoço de Páscoa', 'Jornal de verão']);
        await open(page, ana);
        await expect(lines(page)).toHaveCount(7);
        await checkAccessibility(page);

        if (size.width < 768) {
            await page.getByRole('button', { name: 'Buscar projeto ou pessoa' }).click();
        }
        await search(page).fill('CAIO');
        await expect(lines(page)).toHaveText(['Almoço de Páscoa', 'Jornal de verão']);
        await expect(page).toHaveURL('/projects?search=CAIO');
        await expect(page.getByText('2 de 7 projetos têm “CAIO”.')).toBeVisible();
        await checkAccessibility(page);
        expect(await sideways(page)).toBeLessThanOrEqual(0);

        // Anywhere on the line opens it.
        await page.getByRole('listitem').filter({ hasText: 'Jornal de verão' }).click();
        await expect(page.getByRole('heading', { level: 1, name: 'Jornal de verão' })).toBeVisible();
        await page.goBack();

        await expect(search(page)).toHaveValue('CAIO');
        await expect(lines(page)).toHaveText(['Almoço de Páscoa', 'Jornal de verão']);
        await search(page).fill('pascoa');
        await expect(lines(page)).toHaveText(['Almoço de Páscoa']);
        await search(page).fill('zebra');
        await expect(page.getByText('Nada encontrado para “zebra”.')).toBeVisible();
        await page.getByRole('status').getByRole('button', { name: 'Limpar busca' }).click();
        await expect(lines(page)).toHaveCount(7);
        await expect(page).toHaveURL('/projects');
    });
}

test('a long list comes as it is scrolled, and its last line stays above the field', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    const { workspace, ana, caio } = studio('long');
    const names = Array.from({ length: 45 }, (_, index) => `Projeto ${String(index + 1).padStart(2, '0')}`);
    addProjects(workspace, caio.email, names);
    let pages = 0;
    await page.route(/cursor=/, (route) => (++pages === 1 ? route.abort() : route.continue()));
    await open(page, ana);
    await expect(lines(page).first()).toBeVisible();

    // The first try fails, and what was there stays.
    await page.mouse.wheel(0, 2000);
    await expect(page.getByText('Não foi possível carregar o resto da lista.')).toBeVisible();
    await expect(lines(page)).toHaveCount(20);
    await page.getByRole('button', { name: 'Tentar de novo' }).click();
    await expect(lines(page)).toHaveCount(40);
    await lines(page).last().scrollIntoViewIfNeeded();
    await expect(lines(page)).toHaveText(names);
    await expect(page).toHaveURL('/projects');

    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    const last = await page.getByRole('listitem').filter({ hasText: 'Projeto 45' }).boundingBox();
    const field = await page.locator('.ask-field').boundingBox();
    expect(last!.y + last!.height).toBeLessThanOrEqual(field!.y);
    // Today is still named above the lines.
    await expect(page.locator('.ruler')).toBeInViewport({ ratio: 1 });
});

test('an operator sees their own projects, with nothing to plan @cross-browser', async ({ page, browserName }) => {
    const { workspace, ana, caio } = studio(`own-${browserName}`);
    addProjects(workspace, ana.email, ['Segredo']);
    addProjects(workspace, caio.email, ['Um', 'Dois', 'Tres', 'Quatro', 'Cinco', 'Seis', 'Sete']);
    sql(`update workspaces set task_visibility = 'own' where name = '${workspace}'`);
    await open(page, caio);

    await expect(page.getByRole('heading', { level: 1, name: 'Seus projetos' })).toBeVisible();
    await expect(lines(page)).toHaveText(['Um', 'Dois', 'Tres', 'Quatro', 'Cinco', 'Seis', 'Sete']);
    await expect(page.getByRole('listitem').filter({ hasText: /^Um/ })).toContainText('Sua vez: separar as fotos');
    await expect(page.getByRole('button', { name: 'Pessoa' })).toHaveCount(0);
    await expect(page.getByText('Em planejamento')).toHaveCount(0);
    await checkAccessibility(page);

    await search(page).fill('Ana');
    await expect(page.getByText('Nada encontrado para “Ana”.')).toBeVisible();
    await page.goto('/projects?person=1');
    await expect(lines(page)).toHaveCount(7);
});
