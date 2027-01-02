import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { type Browser, expect, type Page, test as base } from '@playwright/test';
import { baseURL, databaseURL, logFile, owner } from './environment';

/**
 * The first screens that WebKit draws take it some ten seconds more than the same ones later, on the
 * machines of the CI. That start belongs to the browser and to no journey: inside the time of the one
 * that happens to come first, it made that one fail whenever the machine was slow.
 */
async function warmUp(browser: Browser) {
    const account = addAccount('Ana Dona', 'warm-up');
    giveWorkspace(account.email, `Partida ${Date.now()}`);
    const context = await browser.newContext({ baseURL, locale: 'pt-BR' });
    const page = await context.newPage();
    watch(page, []);
    await page.goto('/login');
    await signIn(page, account);
    await openSettings(page);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await context.close();
    // The journeys count their own attempts.
    sql('delete from cache');
}

/** A test that also fails on a script error or a breach of the security policy. */
export const test = base.extend<{ problems: string[] }, { warm: void }>({
    warm: [
        async ({ browser, browserName }, use) => {
            if (browserName === 'webkit') {
                await warmUp(browser);
            }
            await use();
        },
        // A time of its own, apart from the test's.
        { scope: 'worker', auto: true, timeout: 90_000 },
    ],
    problems: [
        async ({ page }, use) => {
            const problems: string[] = [];
            watch(page, problems);
            await use(problems);
            expect(problems).toEqual([]);
        },
        { auto: true },
    ],
});

export function watch(page: Page, problems: string[]) {
    // Without a GPU the effects are drawn in software, which freezes the page. Playwright's Chromium and
    // the CI have none and hide it from the page, so there it gets the look of a browser without WebGL.
    if (process.env.CI || page.context().browser()?.browserType().name() === 'chromium') {
        void page.addInitScript(() => {
            const canvases = HTMLCanvasElement.prototype as { getContext: (...args: unknown[]) => unknown };
            canvases.getContext = new Proxy(canvases.getContext, {
                apply: (getContext, canvas, args) =>
                    String(args[0]).startsWith('webgl') ? null : Reflect.apply(getContext, canvas, args),
            });
        });
    }
    page.on('pageerror', (error) => problems.push(error.message));
    page.on('console', (message) => {
        if (/content security policy/i.test(message.text())) {
            problems.push(message.text());
        }
    });
}

/** The newest link of one kind that was emailed to `email`, once the worker has sent it. */
export async function emailedLink(email: string, kind: 'email/verify' | 'reset-password' | 'invitations') {
    const pattern = new RegExp(`${baseURL}/${kind}/[^\\s"\\\\]+`, 'g');
    const find = () =>
        readFileSync(logFile, 'utf8')
            .split('\n')
            .filter((line) => line.includes('mail logged') && line.includes(`to=${email}`))
            .flatMap((line) => line.match(pattern) ?? [])
            .at(-1);

    await expect.poll(find, { message: `no ${kind} link for ${email}` }).toBeDefined();

    return find() as string;
}

export function sql(statement: string) {
    const psql = process.env.PSQL ?? 'psql';

    execFileSync(psql, [databaseURL, '-v', 'ON_ERROR_STOP=1', '-qc', statement]);
}

/** A journey that only needs a member writes one, instead of going through the onboarding. */
export function giveWorkspace(email: string, name = 'End to end') {
    sql(
        `with created as (insert into workspaces (name, created_at, updated_at) values ('${name}', now(), now()) returning id) ` +
            `insert into workspace_members (workspace_id, user_id, role, created_at, updated_at) ` +
            `select created.id, users.id, 'owner', now(), now() from created, users where users.email = '${email}'`,
    );
}

/** A confirmed account with the seeded owner's password, for journeys that are not about signing up. */
export function addAccount(name: string, tag: string) {
    const email = `${tag}-${Date.now()}@e2e.test`;
    sql(
        `insert into users (name, email, password, email_verified_at, created_at, updated_at) ` +
            `select '${name}', '${email}', password, now(), now(), now() from users where email = '${owner.email}'`,
    );

    return { name, email, password: owner.password };
}

/** Puts someone in the team of a workspace, as an accepted invitation does. */
export function addToTeam(email: string, workspace: string) {
    sql(
        `insert into workspace_members (workspace_id, user_id, role, position, created_at, updated_at) ` +
            `select workspaces.id, users.id, 'operator', 'Designer', now(), now() from workspaces, users ` +
            `where workspaces.name = '${workspace}' and users.email = '${email}'`,
    );
}

export const heading = (page: Page, name: string) => expect(page.getByRole('heading', { name })).toBeVisible();

/** The toast that says `message`, and not its announcement to screen readers. */
export const toast = (page: Page, message: string) =>
    page.getByRole('region', { name: 'Notificações' }).getByText(message);

/** Fails on any serious or critical accessibility violation of the screen as it is now. */
export async function checkAccessibility(page: Page) {
    // What is still fading in has less contrast than the screen will have.
    await page.waitForFunction(() =>
        document
            .getAnimations()
            .every((one) => one.playState !== 'running' || one.effect?.getComputedTiming().iterations === Infinity),
    );
    const { violations } = await new AxeBuilder({ page }).analyze();
    const serious = violations.filter((violation) => ['serious', 'critical'].includes(violation.impact ?? ''));

    expect(
        serious.map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target).join(', ')}`),
    ).toEqual([]);
}

export async function signIn(page: Page, account: { email: string; password: string }) {
    await page.getByRole('textbox', { name: 'E-mail' }).fill(account.email);
    await page.getByLabel('Senha', { exact: true }).fill(account.password);
    await page.getByRole('button', { name: 'Entrar' }).click();
}

export async function signUp(page: Page, account: { name: string; email: string; password: string }) {
    await page.goto('/register');
    await heading(page, 'Crie sua conta');
    await checkAccessibility(page);
    await page.getByLabel('Nome').fill(account.name);
    await page.getByRole('textbox', { name: 'E-mail' }).fill(account.email);
    await page.getByLabel('Senha', { exact: true }).fill(account.password);
    await page.getByLabel('Confirme a senha').fill(account.password);
    await page.getByRole('button', { name: 'Criar conta' }).click();
    await heading(page, 'Confira seu e-mail');
}

/** The home greets the person, whatever the hour. */
export const atHome = (page: Page) =>
    expect(page.getByRole('heading', { level: 1, name: /^(Bom dia|Boa tarde|Boa noite), / })).toBeVisible();

/** The pages of the bar, which a phone keeps behind a button. */
export async function openPages(page: Page) {
    const toggle = page.getByRole('button', { name: 'Abrir as páginas' });
    if ((await toggle.isVisible()) && (await toggle.getAttribute('aria-expanded')) === 'false') {
        await toggle.click();
    }

    return page.getByRole('navigation', { name: 'Páginas' });
}

/** From the home to the settings. */
export async function openSettings(page: Page) {
    await atHome(page);
    await (await openPages(page)).getByRole('link', { name: 'Configurações' }).click();
}

/** Of the screens outside the application's frame. */
export const signOutButton = (page: Page) => page.getByRole('button', { name: 'Sair' });

/** The person's avatar in the frame's bar, which opens their menu. */
export const personButton = (page: Page) => page.getByRole('button', { name: /^Menu de / });

/** Signed in, inside the frame or out of it. */
export const signedIn = (page: Page) => expect(signOutButton(page).or(personButton(page))).toBeVisible();

/** Signs out from the person's menu. */
export async function signOutFromMenu(page: Page) {
    await personButton(page).click();
    await page.getByRole('menuitem', { name: 'Sair' }).click();
}

/** A section of the settings, whose value is part of the link's name. */
export const section = (page: Page, name: string) => sections(page).getByRole('link', { name: new RegExp(`^${name}`) });

export const sections = (page: Page) => page.getByRole('navigation', { name: 'Seções das configurações' });

/** A wide PNG with a transparent half, made by the browser itself. */
export async function picture(page: Page) {
    const url = await page.evaluate(() => {
        const canvas = document.createElement('canvas');
        canvas.width = 320;
        canvas.height = 240;
        canvas.getContext('2d')?.fillRect(0, 0, 160, 240);

        return canvas.toDataURL('image/png');
    });

    return { name: 'me.png', mimeType: 'image/png', buffer: Buffer.from(url.slice(url.indexOf(',') + 1), 'base64') };
}
