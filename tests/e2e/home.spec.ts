import { expect, type Page } from '@playwright/test';
import {
    addAccount,
    addToTeam,
    atHome,
    checkAccessibility,
    giveWorkspace,
    openPages,
    signIn,
    sql,
    test,
    toast,
    watch,
} from './support';

const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

/** An owner and an operator of one workspace, whose maestro is not the default one. */
function team(tag: string) {
    sql('delete from cache');
    const workspace = `Agencia ${tag} ${Date.now()}`;
    const ana = addAccount('Ana Dona', `home-owner-${tag}`);
    const caio = addAccount('Caio Lima', `home-operator-${tag}`);
    giveWorkspace(ana.email, workspace);
    addToTeam(caio.email, workspace);
    sql(
        `insert into maestros (workspace_id, name, shape, eye_color, tone, autonomy, created_at, updated_at) ` +
            `select id, 'Nina', 'ball', '#6b3a1e', 'light', 'medium', now(), now() from workspaces where name = '${workspace}'`,
    );

    return { owner: ana, operator: caio };
}

async function open(page: Page, account: { email: string; password: string }) {
    await page.goto('/login');
    await signIn(page, account);
    await atHome(page);
    // Its code and its pictures come after the words.
    await expect(page.locator('.maestro-stage-character[data-ready]')).toBeVisible();
}

const homes = [
    {
        role: 'owner',
        summary: 'Três coisas dependem de você.',
        second: 'A arte da Cafeteria Aurora passou do prazo.',
        action: 'Ver o plano',
        field: 'Conte ao Nina o que você quer alcançar',
    },
    {
        role: 'operator',
        summary: 'Você tem três tarefas hoje.',
        second: 'Depois, as legendas da Clínica Vida.',
        action: 'Estou travado',
        field: 'Conte ao Nina como está indo',
    },
] as const;

for (const { role, summary, second, action, field } of homes) {
    test(`the home of an ${role}, with a keyboard @cross-browser`, async ({ page, browserName }) => {
        await open(page, team(`${role}-${browserName}`)[role]);

        await expect(page.getByRole('heading', { level: 1 })).toContainText(summary);
        await checkAccessibility(page);

        const item = page.getByRole('button', { name: second });
        await item.focus();
        await page.keyboard.press('Enter');
        await expect(item).toHaveAttribute('aria-expanded', 'true');
        await expect(page.getByRole('button', { name: action })).toHaveCount(1);
        await page.getByRole('button', { name: action }).click();
        await expect(toast(page, 'Ainda não implementado')).toBeVisible();

        await page.getByRole('textbox', { name: field }).fill('Dobrar as vendas');
        await page.keyboard.press('Enter');
        await expect(page.getByRole('textbox', { name: field })).toHaveValue('Dobrar as vendas');
        await checkAccessibility(page);
    });
}

for (const size of [
    { width: 1920, height: 1080 },
    { width: 1440, height: 940 },
    { width: 1024, height: 768 },
    { width: 768, height: 1024 },
    { width: 390, height: 844 },
    { width: 340, height: 700 },
]) {
    test(`the home fits at ${size.width}x${size.height}`, async ({ page, browser, problems }, info) => {
        const accounts = team(`fit-${size.width}`);
        // The hour of the approved pictures.
        const morning = new Date(new Date().setHours(9, 5, 0, 0));

        for (const role of ['owner', 'operator'] as const) {
            const theirs = role === 'owner' ? page : await (await browser.newContext({ locale: 'pt-BR' })).newPage();
            if (theirs !== page) {
                watch(theirs, problems);
            }
            await theirs.setViewportSize(size);
            await theirs.clock.setFixedTime(morning);
            await open(theirs, accounts[role]);
            await checkAccessibility(theirs);
            expect(await sideways(theirs), role).toBeLessThanOrEqual(0);
            await info.attach(role, { body: await theirs.screenshot({ fullPage: true }), contentType: 'image/png' });

            await (await openPages(theirs)).getByRole('button', { name: 'Projetos' }).click();
            await expect(toast(theirs, 'Ainda não implementado')).toBeVisible();
            await expect(theirs).toHaveURL('/');
            expect(await sideways(theirs), `${role} with a toast`).toBeLessThanOrEqual(0);
            if (theirs !== page) {
                await theirs.context().close();
            }
        }
    });
}
