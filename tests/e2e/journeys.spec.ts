import { operator, owner, unverified } from './environment';
import {
    checkAccessibility,
    emailedLink,
    giveWorkspace,
    heading,
    settingsButton,
    signIn,
    signOutButton,
    signUp,
    sql,
    test,
    watch,
} from './support';
import { expect } from '@playwright/test';

const newAccount = (tag: string) => ({
    name: 'Ana Souza',
    email: `ana-${tag}-${Date.now()}@e2e.test`,
    password: 'correct horse battery',
});

test('signs up, confirms, signs in, and signs out @cross-browser', async ({ page, browserName }) => {
    const account = newAccount(browserName);

    await signUp(page, account);
    await checkAccessibility(page);

    await page.goto(await emailedLink(account.email, 'email/verify'));
    await heading(page, 'Confirme seu e-mail');
    await checkAccessibility(page);
    await page.getByRole('button', { name: 'Confirmar e-mail' }).click();
    await heading(page, 'E-mail confirmado');
    await checkAccessibility(page);

    await page.getByRole('link', { name: 'Entrar' }).click();
    await heading(page, 'Bem-vindo de volta');
    await checkAccessibility(page);
    await signIn(page, account);
    await expect(signOutButton(page)).toBeVisible();
    // It belongs to no workspace yet.
    await expect(page).toHaveURL('/onboarding');
    await checkAccessibility(page);

    await signOutButton(page).click();
    await heading(page, 'Bem-vindo de volta');

    await page.goBack();
    await page.waitForLoadState('networkidle');
    await expect(signOutButton(page)).toHaveCount(0);
});

test('refuses an unconfirmed account and resends from there', async ({ page }) => {
    const account = newAccount('unconfirmed');
    await signUp(page, account);

    await page.goto('/login');
    await signIn(page, account);
    await expect(page.getByRole('alert')).toContainText('Confirme seu e-mail para entrar.');
    await checkAccessibility(page);

    await page.getByRole('link', { name: 'Reenviar confirmação' }).click();
    await heading(page, 'Confira seu e-mail');
    await page.getByRole('button', { name: 'Reenviar e-mail' }).click();
    await expect(page.getByRole('status')).toContainText('Pedido recebido.');

    await page.goto(await emailedLink(account.email, 'email/verify'));
    await page.getByRole('button', { name: 'Confirmar e-mail' }).click();
    await page.getByRole('link', { name: 'Entrar' }).click();
    await signIn(page, account);
    await expect(signOutButton(page)).toBeVisible();
});

test('recovers the password and signs the other browser out', async ({ page, browser, problems }) => {
    const other = await browser.newPage();
    watch(other, problems);
    await other.goto('/login');
    await signIn(other, operator);
    await expect(signOutButton(other)).toBeVisible();

    await page.goto('/forgot-password');
    await checkAccessibility(page);
    await page.getByLabel('E-mail').fill(operator.email);
    await page.getByRole('button', { name: 'Enviar link' }).click();
    await heading(page, 'Confira seu e-mail');
    await checkAccessibility(page);

    const replacement = 'a brand new password';
    await page.goto(await emailedLink(operator.email, 'reset-password'));
    await heading(page, 'Crie uma nova senha');
    await checkAccessibility(page);
    await page.getByLabel('Senha', { exact: true }).fill(replacement);
    await page.getByLabel('Confirme a senha').fill(replacement);
    await page.getByRole('button', { name: 'Salvar nova senha' }).click();
    await heading(page, 'Senha atualizada');
    await checkAccessibility(page);

    await other.reload();
    await heading(other, 'Bem-vindo de volta');
    await other.close();

    await page.goto('/login');
    await signIn(page, operator);
    await expect(page.getByLabel('E-mail')).toHaveAttribute('aria-invalid', 'true');
    await checkAccessibility(page);
    await signIn(page, { email: operator.email, password: replacement });
    await expect(signOutButton(page)).toBeVisible();
});

test('lands on the page that asked for the sign-in', async ({ page }) => {
    giveWorkspace(owner.email);
    await page.goto('/');
    await heading(page, 'Bem-vindo de volta');
    await signIn(page, owner);

    await expect(settingsButton(page)).toBeVisible();
    await expect(page).toHaveURL('/');
});

test('gives expired and invalid links their own screen', async ({ page }) => {
    await page.goto('/email/verify/not-a-token');
    await heading(page, 'Este link não vale mais');
    await checkAccessibility(page);

    await page.goto('/login');
    await signIn(page, unverified);
    await page.getByRole('link', { name: 'Reenviar confirmação' }).click();
    await page.getByRole('button', { name: 'Reenviar e-mail' }).click();
    const link = await emailedLink(unverified.email, 'email/verify');
    sql(
        `update email_verification_tokens set issued_at = now() - interval '2 days', expires_at = now() - interval '1 day'`,
    );
    await page.goto(link);
    await heading(page, 'Este link expirou');
    await checkAccessibility(page);
    await expect(page.getByRole('link', { name: 'Enviar um novo link' })).toBeVisible();

    await page.goto(`/reset-password/not-a-token?email=${owner.email}`);
    await heading(page, 'Este link não vale mais');
    await checkAccessibility(page);
});
