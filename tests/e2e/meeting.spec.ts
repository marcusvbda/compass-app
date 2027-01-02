import { expect, type Page, type TestInfo } from '@playwright/test';
import {
    addAccount,
    addToTeam,
    atHome,
    checkAccessibility,
    giveWorkspace,
    signIn,
    sql,
    test,
    toast,
    watch,
} from './support';

// The maestro answers by script (meetings/script.go), which reads only what a model would.
const sizes = [
    { name: 'desktop', width: 1440, height: 940 },
    { name: 'phone', width: 390, height: 844 },
] as const;

const submit = (page: Page) => page.locator('.talk-submit');
const asks = (page: Page, question: string | RegExp) =>
    expect(page.getByRole('heading', { level: 1, name: question })).toBeVisible({ timeout: 15_000 });
const sideways = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

/** An owner with one person in the team, signed in. */
async function owner(page: Page, tag: string) {
    sql('delete from cache');
    const workspace = `Estudio ${tag} ${Date.now()}`;
    const ana = addAccount('Ana Dona', `meeting-owner-${tag}`);
    const caio = addAccount('Caio Lima', `meeting-operator-${tag}`);
    giveWorkspace(ana.email, workspace);
    addToTeam(caio.email, workspace);
    await page.goto('/login');
    await signIn(page, ana);
    await atHome(page);

    return { ana, caio };
}

/** Starts a meeting from the field of the projects. */
async function start(page: Page, goal: string) {
    await page.goto('/projects');
    await page.getByRole('textbox', { name: 'Seu primeiro objetivo' }).fill(goal);
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/meetings\/\d+$/);
}

/** Asks for a change to the plan, and waits for it. */
async function change(page: Page, words: string) {
    await page.getByRole('textbox', { name: /^Peça um ajuste/ }).fill(words);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: 'Aceitar mudança' })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(words)).toBeVisible();
}

/** What every screen of the meeting has to be, and its picture for whoever reviews it. */
async function inspect(page: Page, info: TestInfo, name: string) {
    await checkAccessibility(page);
    expect(await sideways(page), name).toBeLessThanOrEqual(0);
    // Safari's pictures are taken with a style that the security policy refuses.
    if (info.project.name !== 'webkit') {
        await info.attach(name, { body: await page.screenshot(), contentType: 'image/png' });
    }
}

/** From the goal to the question of the day, with ten of twenty still to be made. */
async function upToTheDay(page: Page, look: (name: string) => Promise<void> = async () => undefined) {
    await asks(page, 'Quantos itens entram nisso?');
    await look('number');
    await submit(page).click();
    await asks(page, 'Como está o material?');
    await page.getByRole('radio', { name: /Falta uma parte/ }).click();
    await look('options');
    await submit(page).click();
    await asks(page, 'Quem cuida do material?');
    await page.getByRole('radio', { name: /Caio Lima/ }).click();
    await look('person');
    await page.getByRole('button', { name: 'Fica com Caio' }).click();
    await asks(page, 'Que dia isso precisa estar pronto?');
}

for (const { name, ...size } of sizes) {
    test(`a goal becomes a project, on a ${name}`, async ({ page }, info) => {
        test.slow();
        await page.setViewportSize(size);
        await owner(page, `goal-${name}`);
        await start(page, 'Quero lançar a linha nova');
        await upToTheDay(page, (screen) => inspect(page, info, screen));
        await inspect(page, info, 'date');
        await submit(page).click();

        await asks(page, 'Posso montar o planejamento?');
        await expect(page.getByText('Caio Lima', { exact: true }).first()).toBeVisible();
        await inspect(page, info, 'closing');
        await page.getByRole('button', { name: 'Montar o plano' }).click();

        await asks(page, /^Entrega em .*, com duas pessoas e seis tarefas\.$/);
        await inspect(page, info, 'plan');

        // A change shows only what changes, and can be left aside.
        await change(page, 'Vou sair de férias');
        await expect(page.getByText('Férias', { exact: true })).toBeVisible();
        await inspect(page, info, 'plan changed');
        await page.getByRole('button', { name: 'Deixar como estava' }).click();
        await asks(page, /^Entrega em /);
        await expect(page.getByText('Férias', { exact: true })).toHaveCount(0);
        await change(page, 'Troque quem faz uma delas');
        await page.getByRole('button', { name: 'Aceitar mudança' }).click();
        await asks(page, /^Entrega em /);

        await page.getByRole('button', { name: 'Aprovar plano' }).click();
        await expect(page).toHaveURL(/\/projects\/\d+$/);
        await asks(page, 'Quero lançar a linha nova');
        await expect(page.getByText(/^Valendo! A primeira é sua/)).toBeVisible();
        const todo = page.getByRole('region', { name: /^A fazer/ });
        await expect(todo.getByRole('listitem')).toHaveCount(6);
        await expect(todo.getByRole('button', { name: 'Começar', exact: true })).toBeVisible();
        await inspect(page, info, 'board just created');

        await page.getByRole('button', { name: 'Opções de Definir' }).click();
        await page.getByRole('menuitem', { name: 'Entregar' }).click();
        await expect(toast(page, 'Ainda não implementado')).toBeVisible();

        // The maestro says which is first only once.
        await page.reload();
        await asks(page, 'Quero lançar a linha nova');
        await expect(page.getByText(/^Valendo!/)).toHaveCount(0);

        await page.goto('/projects');
        await inspect(page, info, 'projects');
        await expect(page.getByRole('link', { name: /^Quero lançar a linha nova/ })).toHaveAttribute(
            'href',
            /\/projects\/\d+$/,
        );
    });

    test(`a plan that does not fit is decided, and can be rejected, on a ${name}`, async ({ page }, info) => {
        test.slow();
        await page.setViewportSize(size);
        await owner(page, `late-${name}`);
        await start(page, 'Quero lançar a linha nova, que dá muito trabalho');
        await upToTheDay(page);
        await submit(page).click();
        await asks(page, 'Posso montar o planejamento?');
        await page.getByRole('button', { name: 'Montar o plano' }).click();

        await asks(page, 'Mudamos o tamanho ou a data?');
        await expect(page.getByRole('button', { name: 'Aprovar plano' })).toHaveCount(0);
        await inspect(page, info, 'plan that does not fit');
        await page.getByRole('button', { name: /^Mudar para / }).click();
        await asks(page, /^Entrega em /);

        await page.getByRole('button', { name: 'Rejeitar' }).click();
        const question = page.getByRole('dialog', { name: 'Rejeitar este plano?' });
        await expect(question.getByRole('button', { name: 'Rejeitar' })).toBeInViewport({ ratio: 1 });
        await inspect(page, info, 'rejecting');
        await question.getByRole('button', { name: 'Rejeitar' }).click();
        await expect(page).toHaveURL('/projects');
        await asks(page, 'Aonde você quer chegar?');
        await expect(page.getByRole('link', { name: /Continuar/ })).toHaveCount(0);
    });

    test(`an answer is changed after seeing what it does, on a ${name}`, async ({ page }, info) => {
        test.slow();
        await page.setViewportSize(size);
        await owner(page, `back-${name}`);
        await start(page, 'Quero lançar a linha nova');
        await upToTheDay(page);

        if (name === 'phone') {
            await page.getByRole('button', { name: /O plano até aqui/ }).click();
            await inspect(page, info, 'plan');
            await page.getByRole('button', { name: 'Mudar: Falta uma parte: 10 itens' }).click();
        } else {
            await page.getByRole('button', { name: 'Mudar: Material' }).click();
        }
        await page.getByRole('radio', { name: /Já está pronto/ }).click();
        await submit(page).click();
        await asks(page, 'Troco por isso?');
        await expect(page.getByText('Não precisa mais', { exact: true })).toBeVisible();
        await inspect(page, info, 'change');

        await page.getByRole('button', { name: 'Trocar e continuar' }).click();
        await asks(page, 'Que dia isso precisa estar pronto?');
        await expect(page.getByRole('button', { name: 'Mudar: Pessoa' })).toHaveCount(0);
    });

    test(`a day that does not fit is decided together, on a ${name}`, async ({ page }, info) => {
        test.slow();
        await page.setViewportSize(size);
        await owner(page, `short-${name}`);
        await start(page, 'Quero lançar a linha nova');
        await upToTheDay(page);

        // The last day on which it only fits without a part.
        await page.locator('.calendar button[data-state="cut"]').last().click();
        await page.getByRole('button', { name: /^Quero o dia/ }).click();
        await asks(page, 'Mudamos o tamanho ou a data?');
        await inspect(page, info, 'shortage');

        await page.getByRole('button', { name: 'Fazer com metade' }).click();
        await asks(page, 'Posso montar o planejamento?');
    });

    test(`a meeting waits for whoever leaves it, on a ${name}`, async ({ page, browser, problems }, info) => {
        await page.setViewportSize(size);
        const { caio } = await owner(page, `leave-${name}`);
        await start(page, 'Quero lançar a linha nova');
        await asks(page, 'Quantos itens entram nisso?');
        await submit(page).click();
        await asks(page, 'Como está o material?');
        const address = page.url();

        await page.getByRole('link', { name: 'Sair e continuar depois' }).click();
        await expect(page).toHaveURL('/projects');
        await inspect(page, info, 'left open');
        await page.getByRole('listitem').filter({ hasText: 'Continuar' }).click();
        await asks(page, 'Como está o material?');
        await expect(page).toHaveURL(address);

        // Whoever does not run the workspace has no meetings at all.
        const elsewhere = await browser.newContext({ locale: 'pt-BR' });
        const operator = await elsewhere.newPage();
        watch(operator, problems);
        await operator.goto('/login');
        await signIn(operator, caio);
        await atHome(operator);
        expect((await operator.goto(address))?.status()).toBe(403);
        await elsewhere.close();
    });
}

test('a vague goal gets a number, and a project in two fronts a fork @cross-browser', async ({
    page,
    browserName,
}, info) => {
    test.slow();
    await owner(page, `vague-${browserName}`);
    // The home sends a goal to a meeting too.
    await page.getByRole('textbox').fill('Quero melhorar as vendas em duas frentes');
    await page.keyboard.press('Enter');
    await asks(page, 'O que estaria diferente se desse certo?');

    await page.getByRole('radio', { name: /Mais gente comprando/ }).click();
    await page.getByLabel('Pedidos por mês: hoje').fill('40');
    await page.getByLabel('Pedidos por mês: quero chegar a').fill('80');
    await expect(page.getByText('Quero ir de 40 para 80 pedidos por mês.')).toBeVisible();
    await inspect(page, info, 'vague goal');
    await submit(page).click();

    await asks(page, 'Quantos itens entram nisso?');
    await page.getByRole('button', { name: 'Outra resposta' }).click();
    await page.getByRole('textbox', { name: 'O que entra nisso?' }).fill('São 30, mas quem aprova é outra pessoa');
    await submit(page).click();
    await asks(page, 'Como está o material?');
    await page.getByRole('radio', { name: /Já está pronto/ }).click();
    await submit(page).click();

    await asks(page, 'Quanto vai para cada lado?');
    await page.getByRole('slider').focus();
    await page.keyboard.press('ArrowRight');
    await inspect(page, info, 'fork');
    await page.getByRole('button', { name: 'Dividir assim' }).click();
    await asks(page, 'Que dia isso precisa estar pronto?');
    await submit(page).click();
    await asks(page, 'Alguém aprova antes de sair?');
    await page.getByRole('button', { name: 'Sim' }).click();
    await asks(page, 'Posso montar o planejamento?');
});
