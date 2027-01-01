import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import {
    checkAccessibility,
    emailedLink,
    heading,
    picture,
    section,
    sections,
    atHome,
    openSettings,
    signIn,
    signUp,
    sql,
    test,
    toast,
    watch,
} from './support';

const password = 'correct horse battery';

/** A confirmed account that belongs to no workspace, signed in. */
async function newcomer(page: Page, tag: string) {
    const account = { name: 'Ana Souza', email: `new-${tag}-${Date.now()}@e2e.test`, password };
    await signUp(page, account);
    await page.goto(await emailedLink(account.email, 'email/verify'));
    await page.getByRole('button', { name: 'Confirmar e-mail' }).click();
    await page.getByRole('link', { name: 'Entrar' }).click();
    await signIn(page, account);
    await heading(page, 'Vamos criar seu workspace');

    return account;
}

const continueButton = (page: Page) => page.getByRole('button', { name: 'Continuar' });
const workspaceName = (page: Page) => page.getByRole('textbox', { name: 'Nome do workspace' });
const maestroName = (page: Page) => page.getByRole('textbox', { name: 'Nome do maestro' });
const emailField = (page: Page) => page.getByRole('textbox', { name: 'Convidar por e-mail' });
const brand = (page: Page) =>
    page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--color-brand').trim());

/** Records every maestro and accent the success screen paints, from before the wizard is sent. */
const recordSuccessScreen = (page: Page) =>
    page.evaluate(() => {
        const seen = new Set<string>();
        (window as unknown as { seen: Set<string> }).seen = seen;
        const look = () => {
            if (location.pathname !== '/onboarding/ready') {
                return;
            }
            const accent = getComputedStyle(document.documentElement).getPropertyValue('--color-brand').trim();
            for (const maestro of document.querySelectorAll('[data-testid="maestro"]')) {
                seen.add(`${maestro.getAttribute('data-shape')} ${accent}`);
            }
        };
        // Once per change of the page, and once per frame for what only a style does.
        new MutationObserver(look).observe(document.body, { subtree: true, childList: true, attributes: true });
        const frame = () => {
            look();
            requestAnimationFrame(frame);
        };
        requestAnimationFrame(frame);
    });

/** The workspace's logo from the server, decoded: a broken or blocked one is taken off the page. */
const logo = async (page: Page) =>
    await expect
        .poll(() =>
            page
                .locator('img[src^="/workspaces/"]')
                .first()
                .evaluate((image: HTMLImageElement) => [image.naturalWidth, image.naturalHeight]),
        )
        .toEqual([256, 256]);

const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

async function invite(page: Page, email: string) {
    await emailField(page).fill(email);
    await emailField(page).press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Quem é essa pessoa?' });
    await dialog.getByRole('textbox', { name: 'Nome' }).fill('Bia Lima');
    await dialog.getByRole('textbox', { name: 'Posição no time' }).fill('Social media');
    await dialog.getByRole('textbox', { name: /Descrição da função/ }).fill('Cuida das redes.');
    await checkAccessibility(page);
    await dialog.getByRole('button', { name: 'Adicionar pessoa' }).click();
}

test('sets up a workspace, invites someone, and they join it @cross-browser', async ({
    page,
    browser,
    browserName,
    problems,
}) => {
    // Two people's whole journey in one test: more than the default time on a slow runner.
    test.slow();
    // The sign-up limit counts by network, and the other specs sign up too.
    sql('delete from cache');
    await newcomer(page, browserName);
    await expect(page).toHaveURL('/onboarding');
    await checkAccessibility(page);

    await continueButton(page).click();
    await expect(workspaceName(page)).toHaveAttribute('aria-invalid', 'true');
    const orange = await brand(page);
    await page.getByRole('radiogroup', { name: 'Cor do workspace' }).getByRole('radio', { name: 'Roxo' }).click();
    expect(await brand(page)).not.toBe(orange);
    await workspaceName(page).fill('Agência Exemplo');
    await page.locator('input[type="file"]').setInputFiles(await picture(page));
    await page.getByRole('dialog', { name: 'Recorte o logo' }).getByRole('button', { name: 'Usar imagem' }).click();
    await expect(page.getByRole('button', { name: 'Trocar logo' })).toBeVisible();
    await checkAccessibility(page);
    await continueButton(page).click();

    await heading(page, 'Escolha o nome do seu maestro');
    await maestroName(page).fill('Nina');
    await page.getByRole('radiogroup', { name: 'Cor dos olhos' }).getByRole('radio', { name: 'Azul' }).click();
    // An own drawing: a PNG with a transparent background.
    await page.getByRole('button', { name: 'Seu próprio' }).click();
    const download = page.waitForEvent('download');
    await page.getByRole('link', { name: 'Baixar o modelo' }).click();
    await page.locator('input[type="file"]').setInputFiles({
        name: 'maestro-camaleao.png',
        mimeType: 'image/png',
        buffer: readFileSync(await (await download).path()),
    });
    await expect(page.getByTestId('cropper')).toBeVisible();
    await checkAccessibility(page);
    await page.getByRole('button', { name: 'Recortar' }).click();
    await expect(page.getByTestId('own-preview')).toBeVisible();
    await page.getByRole('button', { name: 'Usar este mascote' }).click();
    await checkAccessibility(page);
    await continueButton(page).click();

    await heading(page, 'Quanta autonomia o Nina tem?');
    await page.getByRole('slider', { name: 'Nível de autonomia' }).press('End');
    await checkAccessibility(page);

    // The browser's back returns a step without losing anything.
    await page.goBack();
    await expect(maestroName(page)).toHaveValue('Nina');
    await continueButton(page).click();
    await expect(page.getByRole('slider', { name: 'Nível de autonomia' })).toBeVisible();
    await continueButton(page).click();

    // What the owner does comes before the team, which can be skipped.
    await heading(page, 'E você, o que faz na operação?');
    await expect(page.getByRole('textbox', { name: 'Posição no time' })).toHaveValue('Administrador');
    await expect(page.getByRole('switch', { name: 'Participar da operação' })).toBeChecked();
    await page.getByRole('textbox', { name: /O que você faz na operação/ }).fill('Fecha as vendas.');
    await checkAccessibility(page);
    await continueButton(page).click();

    await heading(page, 'Quem trabalha com você?');
    const invitee = `bia-${browserName}-${Date.now()}@e2e.test`;
    await invite(page, invitee);
    await checkAccessibility(page);
    const purple = await brand(page);
    await recordSuccessScreen(page);
    await continueButton(page).click();

    await heading(page, 'Tudo pronto, maestro a postos.');
    await expect(page).toHaveURL('/onboarding/ready');
    // What was chosen, from the first frame: the default maestro and accent never show.
    const shown = await page.evaluate(() => [...(window as unknown as { seen: Set<string> }).seen]);
    expect(shown).toEqual([`own ${purple}`]);
    await checkAccessibility(page);
    // The wizard is behind: going back does not return to it.
    await page.getByRole('link', { name: 'Começar' }).click();
    await openSettings(page);
    await heading(page, 'Seu workspace');
    // In the bar and beside the buttons of the form.
    await expect(page.locator('img[src^="/workspaces/"]')).toHaveCount(2);
    await logo(page);

    for (const [name, title] of [
        ['Maestro', 'Nina, do seu jeito'],
        ['Autonomia', 'Até onde o Nina vai sozinho'],
        ['Kanban', 'Seu Kanban padrão'],
        ['Equipe', 'Sua equipe'],
        ['Conta', 'Sua conta'],
        ['Workspace', 'Seu workspace'],
    ]) {
        await section(page, name).click();
        await heading(page, title);
        await checkAccessibility(page);
    }
    await workspaceName(page).fill('Agência Nova');
    await page.getByRole('button', { name: 'Salvar alterações' }).click();
    await expect(toast(page, 'Alterações salvas.')).toBeVisible();

    // Another person, in a browser of their own.
    const theirs = await browser.newContext({ locale: 'pt-BR' });
    const joining = await theirs.newPage();
    watch(joining, problems);
    await joining.goto(await emailedLink(invitee, 'invitations'));
    await heading(joining, 'Você foi convidado');
    await checkAccessibility(joining);
    await joining.getByLabel('Senha', { exact: true }).fill(password);
    await joining.getByLabel('Confirme a senha').fill(password);
    await joining.getByRole('button', { name: 'Entrar no workspace' }).click();
    await atHome(joining);
    await expect(joining).toHaveURL('/');
    // A member sees the workspace's logo too.
    await logo(joining);

    // The owner sees them in, live or on the next visit.
    await section(page, 'Equipe').click();
    await expect(page.getByRole('list', { name: 'Na equipe' })).toContainText('Bia Lima');
    await expect(page.getByRole('list', { name: 'Na equipe' })).toContainText('Fecha as vendas.');

    await openSettings(joining);
    await heading(joining, 'Sua conta');
    await expect(sections(joining).getByRole('link')).toHaveCount(1);
    await theirs.close();
});

for (const size of [
    { width: 1440, height: 900 },
    { width: 768, height: 1024 },
    { width: 390, height: 844 },
    { width: 340, height: 700 },
]) {
    test(`the onboarding and the settings fit at ${size.width}x${size.height}`, async ({ page }, info) => {
        sql('delete from cache');
        await page.setViewportSize(size);
        await newcomer(page, `size-${size.width}`);

        const fits = async (name: string) => {
            expect(await sideways(page), name).toBeLessThanOrEqual(0);
            await info.attach(name, { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });
        };

        await fits('workspace');
        await workspaceName(page).fill('Agência Exemplo');
        await continueButton(page).click();
        // Each step's fields come in a file of their own.
        await expect(maestroName(page)).toBeVisible();
        await fits('maestro');
        await continueButton(page).click();
        await expect(page.getByRole('slider', { name: 'Nível de autonomia' })).toBeVisible();
        await fits('autonomy');
        await continueButton(page).click();
        await expect(page.getByRole('switch', { name: 'Participar da operação' })).toBeVisible();
        await fits('you');
        await continueButton(page).click();
        await expect(emailField(page)).toBeVisible();
        await invite(page, `fit-${size.width}-${Date.now()}@e2e.test`);
        await fits('team');
        // The list scrolls up and down inside itself, and never sideways.
        const people = page.getByRole('list', { name: 'Pessoas para convidar' });
        expect(await people.evaluate((list) => list.scrollWidth - list.clientWidth), 'invite list').toBe(0);
        await continueButton(page).click();
        await heading(page, 'Tudo pronto, maestro a postos.');
        await fits('ready');

        for (const section of ['workspace', 'maestro', 'autonomy', 'kanban', 'team', 'account']) {
            await page.goto(`/settings/${section}`);
            await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
            await fits(`settings-${section}`);
            // The sidebar scrolls up and down inside itself, and never sideways.
            const places = page.locator('.sidebar');
            expect(await places.evaluate((side) => side.scrollWidth - side.clientWidth), `sidebar of ${section}`).toBe(
                0,
            );
        }
    });
}
