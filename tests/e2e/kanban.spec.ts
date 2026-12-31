import { expect, type Page } from '@playwright/test';
import {
    addAccount,
    checkAccessibility,
    giveWorkspace,
    heading,
    personButton,
    section,
    settingsButton,
    signIn,
    signOutFromMenu,
    sql,
    test,
    toast,
} from './support';

async function open(page: Page, account: { email: string; password: string }) {
    await page.goto('/login');
    await signIn(page, account);
    await settingsButton(page).click();
    await section(page, 'Kanban').click();
    await heading(page, 'Seu Kanban padrão');
}

const name = (page: Page) => page.getByRole('textbox', { name: 'Nome da coluna' });
const column = (page: Page, title: string) =>
    page.getByRole('list', { name: 'Colunas do quadro' }).getByRole('button', { name: new RegExp(`^${title}`) });
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

test('edits the default Kanban, which is still there after a reload @cross-browser', async ({ page, browserName }) => {
    sql('delete from cache');
    const ana = addAccount('Ana Dona', `kanban-${browserName}`);
    giveWorkspace(ana.email, `Quadros ${browserName} ${Date.now()}`);
    await open(page, ana);
    await checkAccessibility(page);

    await page.getByRole('button', { name: 'Adicionar etapa antes de concluir' }).click();
    await expect(name(page)).toBeFocused();
    await name(page).fill('Com o cliente');
    await page.getByRole('textbox', { name: /O que acontece aqui/ }).fill('O cliente avalia a arte.');
    await column(page, 'A fazer').click();
    await name(page).fill('Entrada');
    await page.getByRole('radio', { name: 'Roxo' }).click();

    // Leaving with that not saved asks first, wherever it starts from.
    await section(page, 'Equipe').click();
    await expect(page.getByRole('dialog', { name: 'Descartar alterações?' })).toBeVisible();
    await page.getByRole('button', { name: 'Continuar editando' }).click();
    await page.goBack();
    await expect(page.getByRole('dialog', { name: 'Descartar alterações?' })).toBeVisible();
    await page.getByRole('button', { name: 'Continuar editando' }).click();
    await expect(page).toHaveURL('/settings/kanban');
    await signOutFromMenu(page);
    await expect(page.getByRole('dialog', { name: 'Descartar alterações?' })).toBeVisible();
    await page.getByRole('button', { name: 'Continuar editando' }).click();

    await page.getByRole('button', { name: 'Salvar alterações' }).click();
    await expect(toast(page, 'Alterações salvas.')).toBeVisible();
    await expect(section(page, 'Kanban')).toContainText('4');
    await checkAccessibility(page);

    await page.reload();
    await heading(page, 'Seu Kanban padrão');
    await expect(name(page)).toHaveValue('Entrada');
    await expect(page.getByRole('radio', { name: 'Roxo' })).toBeChecked();
    await column(page, 'Com o cliente').click();
    await expect(page.getByRole('textbox', { name: /O que acontece aqui/ })).toHaveValue('O cliente avalia a arte.');

    await page.getByRole('button', { name: 'Remover a etapa Com o cliente' }).click();
    await page.getByRole('button', { name: 'Salvar alterações' }).click();
    await expect(toast(page, 'Alterações salvas.').last()).toBeVisible();
    await page.reload();
    await expect(column(page, 'Com o cliente')).toHaveCount(0);
});

for (const size of [
    { width: 1920, height: 1080 },
    { width: 1440, height: 900 },
    { width: 1100, height: 800 },
    { width: 768, height: 1024 },
    { width: 390, height: 844 },
    { width: 340, height: 700 },
]) {
    test(`the frame and the Kanban fit at ${size.width}x${size.height}`, async ({ page }, info) => {
        sql('delete from cache');
        const ana = addAccount('Ana Dona', `frame-${size.width}`);
        giveWorkspace(ana.email, `Agencia de Marketing e Conteudo ${size.width} ${Date.now()}`);
        await page.setViewportSize(size);
        const fits = async (title: string) => {
            expect(await sideways(page), title).toBeLessThanOrEqual(0);
            const path = info.outputPath(`${title}.png`);
            await page.screenshot({ path, fullPage: false });
            await info.attach(title, { path, contentType: 'image/png' });
        };

        await open(page, ana);
        // The values beside each section stay inside the sidebar, however long the names are.
        if (size.width >= 1280) {
            await expect(section(page, 'Kanban').getByText('3')).toBeInViewport({ ratio: 1 });
        }
        await checkAccessibility(page);
        await fits('kanban');
        await page.getByRole('button', { name: 'Adicionar etapa antes de começar' }).click();
        await page.getByRole('button', { name: 'Adicionar etapa antes de concluir' }).click();
        // The column just added is whole on screen, inside the row that slides.
        await expect(column(page, 'Em revisão')).toBeInViewport({ ratio: 1 });
        // It waits for what is still moving, so the picture is taken of the screen at rest.
        await checkAccessibility(page);
        await fits('kanban-five');

        await personButton(page).click();
        await expect(page.getByRole('menuitem', { name: 'Sua conta' })).toBeVisible();
        // Without WebGL too, the menu is a dark panel: its text is light.
        const painted = await page
            .locator('[data-glass-popup]')
            .evaluate((popup) => getComputedStyle(popup).backgroundColor);
        expect(
            Math.max(
                ...painted
                    .match(/[\d.]+/g)!
                    .slice(0, 3)
                    .map(Number),
            ),
            painted,
        ).toBeLessThan(96);
        await checkAccessibility(page);
        await fits('person-menu');
        await page.keyboard.press('Escape');
        await expect(personButton(page)).toBeFocused();

        await page.goto('/');
        await expect(settingsButton(page)).toBeVisible();
        await fits('home');
        if (size.width < 768) {
            await page.getByRole('button', { name: 'Abrir as páginas' }).click();
            await expect(page.getByRole('navigation', { name: 'Páginas' })).toBeVisible();
            await fits('pages');
        }
    });
}
