import { expect, type Page } from '@playwright/test';
import {
    addAccount,
    addToTeam,
    checkAccessibility,
    giveWorkspace,
    heading,
    section,
    sections,
    atHome,
    openSettings,
    signIn,
    sql,
    test,
    toast,
    watch,
} from './support';

const switcher = (page: Page) => page.getByRole('button', { name: /Trocar de workspace/ });

async function open(page: Page, account: { email: string; password: string }) {
    await page.goto('/login');
    await signIn(page, account);
    await openSettings(page);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}

test('works in several workspaces, and leaves one the moment they are removed @cross-browser', async ({
    page,
    browser,
    browserName,
    problems,
}) => {
    sql('delete from cache');
    const studio = `Estudio ${browserName} ${Date.now()}`;
    const shop = `Loja ${browserName} ${Date.now()}`;
    const ana = addAccount('Ana Dona', `ana-${browserName}`);
    const bia = addAccount('Bia Souza', `bia-${browserName}`);
    giveWorkspace(ana.email, studio);
    giveWorkspace(bia.email, shop);
    addToTeam(bia.email, studio);

    const theirs = await browser.newContext({ locale: 'pt-BR' });
    const guest = await theirs.newPage();
    watch(guest, problems);
    await open(guest, bia);

    // The first one they joined is their own.
    await heading(guest, 'Seu workspace');
    await expect(switcher(guest)).toContainText(shop);
    await switcher(guest).click();
    await expect(guest.getByRole('menuitem', { name: 'Criar meu workspace' })).toHaveCount(0);
    await checkAccessibility(guest);
    await guest.getByRole('menuitemradio', { name: new RegExp(studio) }).click();

    // A guest there: only their account, and none of the other workspace's pages behind.
    await heading(guest, 'Sua conta');
    await expect(switcher(guest)).toContainText(studio);
    await expect(sections(guest).getByRole('link')).toHaveCount(1);
    await checkAccessibility(guest);

    // A tab that waits for the news, on a channel of its own.
    const joined = guest.waitForResponse((response) => response.url().endsWith('/broadcasting/auth') && response.ok());
    await guest.reload();
    await joined;

    await open(page, ana);
    await expect(switcher(page)).toHaveCount(0);
    await section(page, 'Equipe').click();
    await page.getByRole('button', { name: 'Remover Bia Souza da equipe' }).click();
    await heading(page, 'Remover Bia Souza?');
    await checkAccessibility(page);
    await page.getByRole('button', { name: 'Remover', exact: true }).click();
    await expect(page.getByText('Bia Souza saiu da equipe.')).toBeVisible();
    await expect(page.getByText('Ninguém além de você por enquanto.')).toBeVisible();
    // The sidebar counts who is left.
    await expect(section(page, 'Equipe')).toHaveAccessibleName(/^Equipe\s*1$/);

    // The open tab leaves by itself, for the workspace that is still theirs.
    await atHome(guest);
    await openSettings(guest);
    await heading(guest, 'Seu workspace');
    await expect(guest.getByRole('textbox', { name: 'Nome do workspace' })).toHaveValue(shop);
    await expect(switcher(guest)).toHaveCount(0);
    await theirs.close();
});

test('an operator becomes an administrator, and leaves the operation', async ({ page, browser, problems }) => {
    sql('delete from cache');
    const studio = `Estudio admin ${Date.now()}`;
    const ana = addAccount('Ana Dona', 'promotes');
    const bia = addAccount('Bia Souza', 'promoted');
    giveWorkspace(ana.email, studio);
    addToTeam(bia.email, studio);

    const theirs = await browser.newContext({ locale: 'pt-BR' });
    const member = await theirs.newPage();
    watch(member, problems);
    await open(member, bia);
    await heading(member, 'Sua conta');
    await expect(member.getByText('Operador', { exact: true })).toBeVisible();
    await expect(member.getByText('Designer', { exact: true })).toBeVisible();
    await checkAccessibility(member);
    const joined = member.waitForResponse((response) => response.url().endsWith('/broadcasting/auth') && response.ok());
    await member.reload();
    await joined;

    await open(page, ana);
    await section(page, 'Equipe').click();
    await page.getByRole('button', { name: 'Editar Bia Souza' }).click();
    const dialog = page.getByRole('dialog', { name: 'Editar pessoa' });
    await dialog.getByRole('radio', { name: 'Administrador' }).click();
    await expect(dialog.getByRole('textbox', { name: 'Posição no time' })).toHaveValue('Administrador');
    await checkAccessibility(page);
    await dialog.getByRole('button', { name: 'Salvar' }).click();
    await expect(toast(page, 'Alterações salvas.')).toBeVisible();

    // Their open page has the rest of the settings at once.
    await expect(section(member, 'Autonomia')).toBeVisible();
    await member.getByRole('switch', { name: 'Participar da operação' }).click();
    await member.getByRole('button', { name: 'Salvar função' }).click();
    await expect(toast(member, 'Função salva.')).toBeVisible();
    await checkAccessibility(member);
    await section(member, 'Equipe').click();
    await heading(member, 'Sua equipe');
    // The owner is out of their reach.
    await expect(member.getByRole('button', { name: /^(Editar|Remover) Ana Dona/ })).toHaveCount(0);

    // The owner's open page says so too.
    await expect(page.getByRole('list', { name: 'Na equipe' })).toContainText('Só administra, sem receber tarefas.');
    await theirs.close();
});

test('refuses to save a page whose workspace another tab left', async ({ page, context, problems }) => {
    const mine = `Minha ${Date.now()}`;
    const other = `Outra ${Date.now()}`;
    const ana = addAccount('Ana Dona', 'tabs');
    const caio = addAccount('Caio Dono', 'tabs-owner');
    giveWorkspace(ana.email, mine);
    giveWorkspace(caio.email, other);
    addToTeam(ana.email, other);
    await open(page, ana);
    await page.getByRole('textbox', { name: 'Nome do workspace' }).fill('Nome novo');

    const second = await context.newPage();
    watch(second, problems);
    await second.goto('/settings');
    await switcher(second).click();
    await second.getByRole('menuitemradio', { name: new RegExp(other) }).click();
    await heading(second, 'Sua conta');

    await page.getByRole('button', { name: 'Salvar alterações' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'nada foi alterado aqui' })).toBeVisible();
    await checkAccessibility(page);
});

test('a guest creates a workspace of their own', async ({ page }) => {
    const host = `Anfitria ${Date.now()}`;
    const ana = addAccount('Ana Dona', 'host');
    const bia = addAccount('Bia Souza', 'guest');
    giveWorkspace(ana.email, host);
    addToTeam(bia.email, host);
    await open(page, bia);

    await switcher(page).click();
    await page.getByRole('menuitem', { name: 'Criar meu workspace' }).click();
    await heading(page, 'Vamos criar seu workspace');
    await page.getByRole('button', { name: 'Voltar ao workspace' }).click();
    await atHome(page);

    await page.goto('/onboarding');
    await page.getByRole('textbox', { name: 'Nome do workspace' }).fill('Estudio da Bia');
    await page.getByRole('button', { name: 'Continuar' }).click();
    await expect(page.getByRole('textbox', { name: 'Nome do maestro' })).toBeVisible();
    await page.getByRole('button', { name: 'Continuar' }).click();
    await expect(page.getByRole('slider', { name: 'Nível de autonomia' })).toBeVisible();
    await page.getByRole('button', { name: 'Continuar' }).click();
    await expect(page.getByRole('switch', { name: 'Participar da operação' })).toBeVisible();
    await page.getByRole('button', { name: 'Continuar' }).click();
    await page.getByRole('button', { name: 'Pular' }).click();
    await heading(page, 'Tudo pronto, maestro a postos.');

    await page.goto('/settings');
    await heading(page, 'Seu workspace');
    await switcher(page).click();
    await expect(page.getByRole('menuitemradio')).toHaveCount(2);
    // One of their own is the limit for now.
    await expect(page.getByRole('menuitem', { name: 'Criar meu workspace' })).toHaveCount(0);
    await page.goto('/onboarding');
    await expect(page).toHaveURL('/');
});

for (const size of [
    { width: 1440, height: 900 },
    { width: 1024, height: 768 },
    { width: 768, height: 1024 },
    { width: 390, height: 844 },
    { width: 340, height: 700 },
]) {
    test(`the workspace switcher and the removal fit at ${size.width}x${size.height}`, async ({ page }, info) => {
        const long = `Agencia de Marketing Digital e Conteudo ${size.width}`;
        const ana = addAccount('Ana Dona', `fit-${size.width}`);
        const bia = addAccount('Bia Souza', `fit-guest-${size.width}`);
        giveWorkspace(ana.email, long);
        giveWorkspace(bia.email, `Outra ${size.width}`);
        addToTeam(bia.email, long);
        addToTeam(ana.email, `Outra ${size.width}`);
        await page.setViewportSize(size);
        await open(page, ana);
        const fits = async (name: string) => {
            const sideways = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
            expect(sideways, name).toBeLessThanOrEqual(0);
            await info.attach(name, { body: await page.screenshot(), contentType: 'image/png' });
        };

        await switcher(page).click();
        await expect(page.getByRole('menuitemradio')).toHaveCount(2);
        await fits('switcher');
        await page.keyboard.press('Escape');
        await expect(switcher(page)).toBeFocused();
        await page.goto('/settings/team');
        await page.getByRole('button', { name: 'Editar Bia Souza' }).click();
        await page.getByRole('radio', { name: 'Administrador' }).click();
        await fits('role');
        await page.getByRole('button', { name: 'Cancelar' }).click();
        await page.getByRole('button', { name: 'Remover Bia Souza da equipe' }).click();
        await fits('removal');
    });
}
