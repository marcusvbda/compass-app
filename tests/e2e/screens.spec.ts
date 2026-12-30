import { expect, type Page } from '@playwright/test';
import { test } from './support';

const sizes = [
    { width: 2048, height: 1152 },
    { width: 1440, height: 900 },
    { width: 768, height: 1024 },
    { width: 390, height: 844 },
];

test.use({ contextOptions: { reducedMotion: 'reduce' } });

async function settle(page: Page) {
    await page.waitForLoadState('networkidle');
    await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all(Array.from(document.images, (image) => image.decode().catch(() => undefined)));
        (document.activeElement as HTMLElement | null)?.blur();
    });
}

for (const size of sizes) {
    const name = `${size.width}x${size.height}`;

    test(`the login fits at ${name}`, async ({ page }, info) => {
        await page.setViewportSize(size);
        await page.goto('/login');
        await settle(page);
        await info.attach(`login-${name}`, { body: await page.screenshot(), contentType: 'image/png' });

        const sideways = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(sideways).toBeLessThanOrEqual(0);
    });

    // Kept with the run for the owner to approve. Baselines follow the approval.
    test(`the other screens fit at ${name}`, async ({ page }, info) => {
        await page.setViewportSize(size);
        for (const path of [
            'register',
            'forgot-password',
            'forgot-password/sent',
            'password-updated',
            'email/verify',
        ]) {
            await page.goto(`/${path}`);
            await settle(page);
            const sideways = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
            expect(sideways, path).toBeLessThanOrEqual(0);
            await info.attach(`${path.replace('/', '-')}-${name}`, {
                body: await page.screenshot({ fullPage: true }),
                contentType: 'image/png',
            });
        }
    });
}
