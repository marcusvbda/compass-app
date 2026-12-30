import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import { checkAccessibility, emailedLink, heading, signIn, signOutButton, signUp, sql, test } from './support';

/** A confirmed account that belongs to no workspace, signed in. */
async function newcomer(page: Page, tag: string) {
    const account = {
        name: 'Ana Souza',
        email: `new-${tag}-${Date.now()}@e2e.test`,
        password: 'correct horse battery',
    };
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
const brand = (page: Page) =>
    page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--color-brand').trim());

const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

test('takes a newcomer through the two steps and saves nothing @cross-browser', async ({ page, browserName }) => {
    // The sign-up limit counts by network, and the other specs sign up too.
    sql('delete from cache');
    await newcomer(page, browserName);
    await expect(page).toHaveURL('/onboarding');
    await page.goto('/');
    await expect(page).toHaveURL('/onboarding');
    await checkAccessibility(page);

    // Moving between steps is the wizard's alone: Inertia must not reload the page.
    const reloads: string[] = [];
    page.on('request', (request) => {
        if (request.headers()['x-inertia']) {
            reloads.push(request.url());
        }
    });

    await continueButton(page).click();
    await expect(workspaceName(page)).toHaveAttribute('aria-invalid', 'true');
    await checkAccessibility(page);

    const orange = await brand(page);
    await page.getByRole('radio', { name: 'Roxo' }).click();
    expect(await brand(page)).not.toBe(orange);
    await workspaceName(page).fill('Agência Exemplo');
    await continueButton(page).click();

    await heading(page, 'Escolha o nome do seu maestro');
    await expect(maestroName(page)).toHaveValue('Tom');
    await expect(continueButton(page)).toBeDisabled();
    await maestroName(page).fill('Nina');
    await page.getByRole('radio', { name: 'Rosinha' }).click();
    await page.getByRole('radiogroup', { name: 'Cor dos olhos' }).getByRole('radio', { name: 'Azul' }).click();
    await page.getByRole('radio', { name: 'Brincalhão' }).click();
    await checkAccessibility(page);

    // The browser's back returns to the first step without losing anything.
    await page.goBack();
    await heading(page, 'Vamos criar seu workspace');
    await expect(workspaceName(page)).toHaveValue('Agência Exemplo');
    await continueButton(page).click();
    await expect(maestroName(page)).toHaveValue('Nina');
    await expect(page.getByRole('radio', { name: 'Rosinha' })).toBeChecked();

    // An own drawing: a PNG with a transparent background.
    await page.getByRole('button', { name: 'Seu próprio' }).click();
    const download = page.waitForEvent('download');
    await page.getByRole('link', { name: 'Baixar o modelo' }).click();
    await page.locator('input[type="file"]').setInputFiles({
        name: 'maestro-camaleao.png',
        mimeType: 'image/png',
        buffer: readFileSync(await (await download).path()),
    });
    // It opens to be cut, by the sliders or by dragging.
    await expect(page.getByTestId('cropper')).toBeVisible();
    await page.getByRole('slider', { name: 'Zoom' }).press('ArrowRight');
    await checkAccessibility(page);
    await page.getByRole('button', { name: 'Recortar' }).click();
    await expect(page.getByTestId('own-preview')).toBeVisible();
    await page.getByRole('slider', { name: 'Tamanho' }).press('ArrowRight');
    await checkAccessibility(page);
    await page.getByRole('button', { name: 'Usar este mascote' }).click();
    await expect(page.getByRole('radio', { name: 'Seu próprio' })).toBeChecked();
    await expect(page.getByRole('slider', { name: 'Tamanho' })).toHaveAttribute('aria-valuenow', '105');
    await checkAccessibility(page);

    // Back past the first step: asked, and staying keeps everything.
    await page.getByRole('button', { name: 'Voltar' }).click();
    await heading(page, 'Vamos criar seu workspace');
    await page.goBack();
    const dialog = page.getByRole('dialog', { name: 'Sair sem concluir?' });
    await expect(dialog).toBeVisible();
    await checkAccessibility(page);
    await dialog.getByRole('button', { name: 'Continuar aqui' }).last().click();
    await expect(workspaceName(page)).toHaveValue('Agência Exemplo');

    expect(reloads).toEqual([]);

    // A reload asks too, and nothing was stored.
    let asked = '';
    page.once('dialog', (prompt) => {
        asked = prompt.type();
        void prompt.accept();
    });
    await page.reload();
    expect(asked).toBe('beforeunload');
    await expect(workspaceName(page)).toHaveValue('');

    await signOutButton(page).click();
    await heading(page, 'Bem-vindo de volta');
});

for (const size of [
    { width: 1440, height: 900 },
    { width: 768, height: 1024 },
    { width: 390, height: 844 },
    { width: 340, height: 700 },
]) {
    test(`the onboarding fits at ${size.width}x${size.height}`, async ({ page }, info) => {
        sql('delete from cache');
        await page.setViewportSize(size);
        await newcomer(page, `size-${size.width}`);

        expect(await sideways(page)).toBeLessThanOrEqual(0);
        await info.attach('step-1', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });

        await workspaceName(page).fill('Agência Exemplo');
        await continueButton(page).click();
        await heading(page, 'Escolha o nome do seu maestro');

        expect(await sideways(page)).toBeLessThanOrEqual(0);
        await info.attach('step-2', { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });
    });
}
