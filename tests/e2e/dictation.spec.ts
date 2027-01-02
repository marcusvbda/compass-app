import { expect } from '@playwright/test';
import { addAccount, atHome, checkAccessibility, giveWorkspace, signIn, test } from './support';

/** A tone in the place of a microphone. What records it, sends it, and checks it is all real. */
const tone = () => {
    navigator.mediaDevices.getUserMedia = () => {
        const audio = new AudioContext();
        const out = audio.createMediaStreamDestination();
        const source = audio.createOscillator();
        source.connect(out);
        source.start();

        return Promise.resolve(out.stream);
    };
};

test('what is said becomes text, and is only sent by the person', async ({ page }) => {
    const account = addAccount('Ana Dona', 'dictation');
    giveWorkspace(account.email, 'Ditado');
    await page.addInitScript(tone);
    await page.goto('/login');
    await signIn(page, account);
    await atHome(page);
    await page.goto('/projects');
    const field = page.getByRole('textbox', { name: 'Seu primeiro objetivo' });
    await field.fill('Antes:');
    const allowed = () =>
        (document as { featurePolicy?: { allowsFeature: (name: string) => boolean } }).featurePolicy?.allowsFeature(
            'microphone',
        );
    expect(await page.evaluate(allowed), 'the headers allow the microphone').toBe(true);

    await page.getByRole('button', { name: 'Falar em vez de digitar' }).click();
    await expect(page.locator('.talk-clock')).toHaveText('0:01');
    await checkAccessibility(page);
    await page.getByRole('button', { name: 'Parar de gravar' }).click();

    await expect(field).toHaveValue('Antes: Texto ditado de exemplo');
    await expect(page).toHaveURL('/projects');
});
