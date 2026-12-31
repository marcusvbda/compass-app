import { expect, type Page, type TestInfo } from '@playwright/test';
import {
    addAccount,
    addToTeam,
    checkAccessibility,
    giveWorkspace,
    heading,
    section,
    settingsButton,
    signIn,
    sql,
    test,
    toast,
    watch,
} from './support';

async function open(page: Page, account: { email: string; password: string }) {
    await page.goto('/login');
    await signIn(page, account);
    await settingsButton(page).click();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
}

/** A wide PNG with a transparent half, made by the browser itself. */
async function picture(page: Page) {
    const url = await page.evaluate(() => {
        const canvas = document.createElement('canvas');
        canvas.width = 320;
        canvas.height = 240;
        canvas.getContext('2d')?.fillRect(0, 0, 160, 240);

        return canvas.toDataURL('image/png');
    });

    return { name: 'me.png', mimeType: 'image/png', buffer: Buffer.from(url.slice(url.indexOf(',') + 1), 'base64') };
}

/** A photo from the server, decoded: a broken or blocked one is taken off the page. */
const saved = (page: Page) => page.locator('img[src^="/avatars/"]');

const decoded = async (page: Page) =>
    await expect
        .poll(() =>
            saved(page)
                .first()
                .evaluate((image: HTMLImageElement) => [image.naturalWidth, image.naturalHeight]),
        )
        .toEqual([256, 256]);

async function choosePhoto(page: Page) {
    await page.locator('input[type="file"]').setInputFiles(await picture(page));
    await expect(page.getByRole('dialog', { name: 'Recorte a foto' })).toBeVisible();
}

test('a photo is sent, cut, saved, and seen by the team @cross-browser', async ({
    page,
    browser,
    browserName,
    problems,
}) => {
    sql('delete from cache');
    const studio = `Retrato ${browserName} ${Date.now()}`;
    const ana = addAccount('Ana Dona', `avatar-${browserName}`);
    const bia = addAccount('Bia Souza', `avatar-guest-${browserName}`);
    giveWorkspace(ana.email, studio);
    addToTeam(bia.email, studio);
    await open(page, bia);
    await heading(page, 'Sua conta');
    await checkAccessibility(page);

    await choosePhoto(page);
    await checkAccessibility(page);
    await page.getByRole('slider', { name: 'Zoom' }).press('ArrowRight');
    await page.getByRole('button', { name: 'Usar foto' }).click();
    // The draft, before anything is sent: once beside the buttons and once in the preview.
    await expect(page.locator('img[src^="data:image/jpeg"]')).toHaveCount(2);
    await page.getByRole('button', { name: 'Salvar perfil' }).click();
    await expect(toast(page, 'Perfil salvo.')).toBeVisible();
    // Saved, it is also the person's button in the bar.
    await expect(saved(page)).toHaveCount(3);
    await decoded(page);
    await checkAccessibility(page);

    const owners = await browser.newContext({ locale: 'pt-BR' });
    const host = await owners.newPage();
    watch(host, problems);
    await open(host, ana);
    await section(host, 'Equipe').click();
    await expect(host.getByText('Bia Souza')).toBeVisible();
    await expect(saved(host)).toHaveCount(1);
    await decoded(host);
    await checkAccessibility(host);
    await owners.close();

    await page.getByRole('button', { name: 'Remover foto' }).click();
    // The draft already shows the initials: wait for the server before leaving the page.
    const removed = page.waitForResponse(
        (response) => response.request().method() === 'PUT' && response.url().endsWith('/settings/account'),
    );
    await page.getByRole('button', { name: 'Salvar perfil' }).click();
    expect((await removed).status()).toBe(204);
    await page.reload();
    await heading(page, 'Sua conta');
    await expect(saved(page)).toHaveCount(0);
});

for (const size of [
    { width: 1440, height: 900 },
    { width: 768, height: 1024 },
    { width: 390, height: 844 },
    { width: 340, height: 700 },
]) {
    test(`the avatar of the account fits at ${size.width}x${size.height}`, async ({ page }, info: TestInfo) => {
        sql('delete from cache');
        const ana = addAccount('Ana Dona', `avatar-fit-${size.width}`);
        giveWorkspace(ana.email, `Medida ${size.width} ${Date.now()}`);
        await page.setViewportSize(size);
        await open(page, ana);
        await page.goto('/settings/account');
        await heading(page, 'Sua conta');
        const fits = async (name: string, fullPage = true) => {
            const sideways = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
            expect(sideways, name).toBeLessThanOrEqual(0);
            const path = info.outputPath(`${name}.png`);
            await page.screenshot({ path, fullPage });
            await info.attach(name, { path, contentType: 'image/png' });
        };

        await fits('initials');
        await choosePhoto(page);
        await fits('crop', false);
        await page.getByRole('button', { name: 'Usar foto' }).click();
        await expect(page.getByRole('button', { name: 'Remover foto' })).toBeVisible();
        await fits('photo');
    });
}
