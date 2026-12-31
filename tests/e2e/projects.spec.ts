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
} from './support';

const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

/** An owner and an operator of one workspace, with the accent it chose. */
function team(tag: string, accent?: string) {
    sql('delete from cache');
    const workspace = `Agencia ${tag} ${Date.now()}`;
    const ana = addAccount('Ana Dona', `projects-owner-${tag}`);
    const caio = addAccount('Caio Lima', `projects-operator-${tag}`);
    giveWorkspace(ana.email, workspace);
    addToTeam(caio.email, workspace);
    if (accent) {
        sql(`update workspaces set accent_color = '${accent}' where name = '${workspace}'`);
    }

    return { owner: ana, operator: caio };
}

const titles = { owner: 'Aonde você quer chegar?', operator: 'Seu próximo projeto aparece aqui.' } as const;

/** Signs in and opens the projects from the bar. */
async function open(page: Page, account: { email: string; password: string }, role: keyof typeof titles) {
    await page.goto('/login');
    await signIn(page, account);
    await atHome(page);
    await (await openPages(page)).getByRole('link', { name: 'Projetos' }).click();
    await expect(page.getByRole('heading', { level: 1, name: titles[role] })).toBeVisible();
    await expect(page).toHaveURL('/projects');
    await expect(page.locator('.land canvas').first()).not.toHaveAttribute('width', '300');
}

/** What is left of the field's width once its example is written in it. */
const exampleRoom = (page: Page) =>
    page.getByRole('textbox').evaluate(async (input: HTMLInputElement) => {
        await document.fonts.ready;
        const { fontWeight, fontFamily, letterSpacing } = getComputedStyle(input);
        const text = document.createElement('span');
        text.textContent = input.placeholder;
        const size = getComputedStyle(input, '::placeholder').fontSize;
        Object.assign(text.style, { fontSize: size, fontWeight, fontFamily, letterSpacing, whiteSpace: 'nowrap' });
        document.body.append(text);
        const { width } = text.getBoundingClientRect();
        text.remove();

        return input.clientWidth - width;
    });

/** How many pixels of a canvas of the drawing have something on them. */
const painted = (page: Page, canvas: 'ground' | 'above') =>
    page
        .locator('.land canvas')
        .nth(canvas === 'ground' ? 0 : 1)
        .evaluate((element: HTMLCanvasElement) => {
            const { data } = element.getContext('2d')!.getImageData(0, 0, element.width, element.height);
            let count = 0;
            for (let at = 3; at < data.length; at += 4) {
                count += data[at] > 8 ? 1 : 0;
            }

            return count;
        });

test('an owner asks for the first project with a keyboard @cross-browser', async ({ page, browserName }) => {
    await open(page, team(`keys-${browserName}`).owner, 'owner');
    await checkAccessibility(page);
    await expect.poll(() => painted(page, 'ground')).toBeGreaterThan(5000);
    expect(await painted(page, 'above')).toBe(0);

    const field = page.getByRole('textbox', { name: 'Seu primeiro objetivo' });
    await field.focus();
    await page.keyboard.press('Enter');
    await page.keyboard.type('Dobrar as vendas');
    // A spark goes up the way, and is gone once it reaches the light.
    await expect.poll(() => painted(page, 'above')).toBeGreaterThan(50);
    await expect.poll(() => painted(page, 'above')).toBe(0);
    await expect(toast(page, 'Ainda não implementado')).toHaveCount(0);

    await page.keyboard.press('Enter');
    await expect(toast(page, 'Ainda não implementado').first()).toBeVisible();
    await expect(field).toHaveValue('Dobrar as vendas');

    // Safari reaches buttons with Option and Tab.
    const next = browserName === 'webkit' ? 'Alt+Tab' : 'Tab';
    for (const name of ['Falar em vez de digitar', 'Enviar', 'Montar do meu jeito']) {
        await page.keyboard.press(next);
        await expect(page.getByRole('button', { name })).toBeFocused();
    }
    await page.keyboard.press('Enter');
    await expect(field).toHaveValue('Dobrar as vendas');
    await checkAccessibility(page);
});

test('an operator is invited to complete the profile @cross-browser', async ({ page, browserName }) => {
    await open(page, team(`wait-${browserName}`).operator, 'operator');
    await checkAccessibility(page);
    await expect.poll(() => painted(page, 'ground')).toBeGreaterThan(5000);
    await expect(page.getByRole('textbox')).toHaveCount(0);

    await page.getByRole('link', { name: 'Completar perfil' }).focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL('/settings/account');
});

test('nothing moves for an owner who asked for less motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page, team('still').owner, 'owner');

    await page.getByRole('textbox').pressSequentially('Dobrar as vendas', { delay: 20 });

    expect(await painted(page, 'above')).toBe(0);
});

for (const size of [
    { width: 1920, height: 1080 },
    { width: 1440, height: 940 },
    { width: 1024, height: 768 },
    { width: 768, height: 1024 },
    { width: 390, height: 844 },
    { width: 340, height: 700 },
]) {
    for (const role of ['owner', 'operator'] as const) {
        test(`the projects of an ${role} fit at ${size.width}x${size.height}`, async ({ page }, info) => {
            await page.setViewportSize(size);
            await open(page, team(`fit-${role}-${size.width}`)[role], role);
            await expect.poll(() => painted(page, 'ground')).toBeGreaterThan(1000);

            await checkAccessibility(page);
            expect(await sideways(page)).toBeLessThanOrEqual(0);
            if (role === 'owner') {
                expect(await exampleRoom(page), 'the example fits in one line').toBeGreaterThanOrEqual(0);
            }
            await info.attach(role, { body: await page.screenshot({ fullPage: true }), contentType: 'image/png' });
        });
    }
}

// As on a short screen, or with the keyboard of a phone open.
test('the field stays in reach on a screen that is not tall enough', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, team('short').owner, 'owner');
    await page.setViewportSize({ width: 390, height: 400 });

    const field = page.getByRole('textbox');
    await field.focus();

    await expect(field).toBeInViewport({ ratio: 1 });
    const manual = page.getByRole('button', { name: 'Montar do meu jeito' });
    await manual.scrollIntoViewIfNeeded();
    await expect(manual).toBeInViewport({ ratio: 1 });
    expect(await sideways(page)).toBeLessThanOrEqual(0);
});

// A light accent and a dark one, for whoever reviews the pictures.
for (const [name, accent] of [
    ['light', '#f2d338'],
    ['dark', '#1f3a93'],
] as const) {
    test(`the drawing takes a ${name} accent`, async ({ page }, info) => {
        await page.setViewportSize({ width: 1440, height: 940 });
        await open(page, team(`accent-${name}`, accent).owner, 'owner');
        await expect.poll(() => painted(page, 'ground')).toBeGreaterThan(5000);

        await checkAccessibility(page);
        await info.attach(name, { body: await page.screenshot(), contentType: 'image/png' });
    });
}
