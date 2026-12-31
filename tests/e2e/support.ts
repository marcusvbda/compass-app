import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { test as base, expect, type Page } from '@playwright/test';
import { baseURL, databaseURL, logFile, owner } from './environment';

/** A test that also fails on a script error or a breach of the security policy. */
export const test = base.extend<{ problems: string[] }>({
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

/** Fails on any serious or critical accessibility violation of the screen as it is now. */
export async function checkAccessibility(page: Page) {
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

/** What the home has for now. */
export const settingsButton = (page: Page) => page.getByRole('button', { name: 'Configurações' });

export const signOutButton = (page: Page) => page.getByRole('button', { name: 'Sair' });
