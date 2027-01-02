import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ComponentProps, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Conversation } from '@/features/conversation/Conversation';
import type { Dictation } from '@/features/dictation/dictation';
import type { MaestroAppearance } from '@/features/maestro/savedMaestro';
import { stubBrowser } from '../../support/dom';

const maestro: MaestroAppearance = {
    name: 'Nina',
    shape: 'ball',
    eyeColor: '#4a2c17',
    eyes: null,
    skin: null,
    hasDrawing: false,
};
const first = { id: 1, speech: 'Anotado.', question: 'Quantos vão?', openQuestion: 'Como vai ser?' };
const second = { id: 2, speech: 'Certo.', question: 'Que dia?' };

const silent: Dictation = { status: 'idle', seconds: 0, levels: [], failure: null, start: vi.fn(), stop: vi.fn() };

function show(props: Partial<ComponentProps<typeof Conversation>> = {}) {
    const element = (more: typeof props = {}) => (
        <Conversation
            maestro={maestro}
            accent="#ff7a1a"
            turn={first}
            state={{ status: 'asking' }}
            submit={{ label: 'Responder', onSubmit: vi.fn() }}
            onOwnWords={vi.fn()}
            {...props}
            {...more}
        >
            <input aria-label="Quantidade" />
        </Conversation>
    );
    const view = render(element());

    return { ...view, update: (more: typeof props) => view.rerender(element(more)) };
}

beforeEach(() => stubBrowser());
afterEach(() => vi.unstubAllGlobals());

const words = () => screen.getByRole('textbox', { name: 'Como vai ser?' });
const button = (name: string) => screen.getByRole('button', { name });

describe('a turn of the conversation', () => {
    it('shows who asks, what, and where to answer', async () => {
        const onSubmit = vi.fn();
        show({ submit: { label: 'Fechar', onSubmit } });

        expect(screen.getByText('Nina')).toBeVisible();
        expect(screen.getByRole('heading', { level: 1, name: 'Quantos vão?' })).toBeVisible();
        expect(screen.getByRole('status')).toHaveTextContent('Anotado. Quantos vão?');
        await userEvent.click(button('Fechar'));

        expect(onSubmit).toHaveBeenCalledOnce();
    });

    it('sends with Enter, unless the answer is not ready', async () => {
        const onSubmit = vi.fn();
        const { update } = show({ submit: { label: 'Responder', onSubmit, disabled: true } });

        await userEvent.type(screen.getByLabelText('Quantidade'), '3{Enter}');
        expect(button('Responder')).toBeDisabled();
        expect(onSubmit).not.toHaveBeenCalled();

        update({ submit: { label: 'Responder', onSubmit } });
        await userEvent.type(screen.getByLabelText('Quantidade'), '{Enter}');
        expect(onSubmit).toHaveBeenCalledOnce();
    });

    it('blocks every way of answering while one is sent', async () => {
        const onSubmit = vi.fn();
        show({ sending: true, submit: { label: 'Responder', onSubmit } });

        expect(button('Responder')).toHaveAttribute('aria-busy', 'true');
        expect(button('Outra resposta')).toBeDisabled();
        await userEvent.type(screen.getByLabelText('Quantidade'), '{Enter}');
        expect(onSubmit).not.toHaveBeenCalled();
    });

    it('shows what the person had said, and why an answer was refused', () => {
        show({ sent: { text: 'São duas', spoken: true }, error: <p>Não deu</p> });

        expect(screen.getByText('São duas')).toHaveTextContent('Sua resposta: São duas');
        expect(screen.getByText('Não deu')).toBeVisible();
    });

    it('may have a single way of answering', () => {
        show({ onOwnWords: undefined, submit: undefined, aside: <button type="button">Deixar</button> });

        expect(screen.getAllByRole('button')).toEqual([button('Deixar')]);
    });
});

describe('another answer', () => {
    it('opens a field for the person’s own words, and goes back', async () => {
        const onOwnWords = vi.fn();
        show({ onOwnWords });
        await userEvent.click(button('Outra resposta'));

        expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Como vai ser?');
        expect(screen.queryByLabelText('Quantidade')).not.toBeInTheDocument();
        expect(button('Responder')).toBeDisabled();
        await userEvent.type(words(), '  Ainda não sei ');
        await userEvent.click(button('Responder'));
        expect(onOwnWords).toHaveBeenCalledExactlyOnceWith({ text: 'Ainda não sei', spoken: false });

        await userEvent.click(button('Voltar às opções'));
        expect(screen.getByLabelText('Quantidade')).toBeVisible();
        await userEvent.click(button('Outra resposta'));
        expect(words()).toHaveValue('  Ainda não sei ');
    });

    it('does not take what was typed to the next turn', async () => {
        const { update } = show();
        await userEvent.click(button('Outra resposta'));
        await userEvent.type(words(), 'Ainda não sei');

        update({ turn: second });
        expect(screen.getByLabelText('Quantidade')).toBeVisible();
        await userEvent.click(button('Outra resposta'));
        expect(screen.getByRole('textbox', { name: 'Que dia?' })).toHaveValue('');
    });

    it('is the only way when the maestro asks for words', () => {
        show({ openOnly: true });

        expect(screen.getByRole('textbox', { name: 'Quantos vão?' })).toBeVisible();
        expect(screen.queryByRole('button', { name: /opções|Outra/ })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Falar em vez de digitar' })).not.toBeInTheDocument();
    });
});

describe('speaking', () => {
    it('puts what was said after what was typed, and never sends it', async () => {
        const onOwnWords = vi.fn();
        const start = vi.fn<Dictation['start']>((onText) => onText('e mais duas'));
        show({ onOwnWords, dictation: { ...silent, start } });
        await userEvent.click(button('Outra resposta'));
        await userEvent.type(words(), 'Dez ');

        await userEvent.click(button('Falar em vez de digitar'));
        expect(words()).toHaveValue('Dez e mais duas');
        expect(onOwnWords).not.toHaveBeenCalled();

        await userEvent.click(button('Responder'));
        expect(onOwnWords).toHaveBeenCalledExactlyOnceWith({ text: 'Dez e mais duas', spoken: true });
    });

    it('shows that it listens, for how long, and stops', async () => {
        const stop = vi.fn();
        const { update } = show({ openOnly: true, dictation: silent });
        update({ dictation: { ...silent, status: 'recording', seconds: 67.4, levels: [0, 0.5, 1], stop } });

        expect(screen.getByText('Estou ouvindo')).toBeVisible();
        expect(screen.getByText('1:07')).toBeVisible();
        expect(button('Responder')).toBeDisabled();
        await userEvent.click(button('Parar de gravar'));
        expect(stop).toHaveBeenCalledOnce();

        update({ dictation: { ...silent, status: 'transcribing' } });
        expect(screen.getByText('Passando para texto')).toBeVisible();
        expect(button('Parar de gravar')).toBeDisabled();
    });

    it.each([
        ['denied', /bloqueou o microfone/],
        ['no-microphone', /Nenhum microfone/],
        ['failed', /Não consegui passar/],
    ] as const)('says why it could not listen: %s', (failure, message) => {
        show({ openOnly: true, dictation: { ...silent, failure } });

        expect(screen.getByRole('alert')).toHaveTextContent(message);
        expect(screen.getByRole('textbox')).toBeEnabled();
    });
});

describe('waiting for the maestro', () => {
    it('keeps the answer in sight, and reads no piece of what arrives', () => {
        show({ state: { status: 'thinking', speech: 'Dois ca', sent: { text: 'São dois', spoken: false } } });

        expect(screen.getByText('São dois')).toBeVisible();
        expect(screen.getByText('Dois ca')).toHaveAttribute('aria-hidden', 'true');
        expect(screen.getByRole('status')).toHaveTextContent('Nina está pensando.');
        expect(screen.queryByRole('button')).not.toBeInTheDocument();
    });

    it('tries again after a failure, without losing the answer', async () => {
        const onRetry = vi.fn();
        const failed = { status: 'failed', message: 'Não deu.', sent: { text: 'São dois', spoken: false } } as const;
        const { update } = show({ state: { ...failed, onRetry } });

        expect(within(screen.getByRole('alert')).getByText('Não deu.')).toBeVisible();
        expect(screen.getByText('São dois')).toBeVisible();
        await userEvent.click(button('Tentar de novo'));
        expect(onRetry).toHaveBeenCalledOnce();

        update({ state: { ...failed, onRetry, retrying: true } });
        expect(button('Tentar de novo')).toBeDisabled();
        update({ state: failed });
        expect(screen.queryByRole('button')).not.toBeInTheDocument();
    });

    it('gives the new question the focus that the button took with it, and takes it from nothing else', async () => {
        function Page() {
            const [turn, setTurn] = useState<{ id: number; speech: string; question: string }>(first);

            return (
                <>
                    <Conversation
                        maestro={maestro}
                        accent="#ff7a1a"
                        turn={turn}
                        state={{ status: 'asking' }}
                        submit={{ label: 'Responder', onSubmit: () => setTurn({ ...second, id: turn.id + 1 }) }}
                    />
                    <button type="button" onClick={() => setTurn({ ...second, id: turn.id + 1 })}>
                        Fora
                    </button>
                </>
            );
        }
        render(<Page />);
        await userEvent.click(button('Fora'));
        expect(button('Fora')).toHaveFocus();

        button('Fora').blur();
        document.querySelector('form')!.requestSubmit();
        expect(await screen.findByRole('heading', { name: 'Que dia?' })).toHaveFocus();
    });
});
