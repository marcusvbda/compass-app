import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AskField } from '@/features/conversation/AskField';
import { maxSeconds, useDictation } from '@/features/dictation/useDictation';
import { pendingFetch, renderPage, stubFetch } from '../../support/app';
import { stubBrowser } from '../../support/dom';

const track = { stop: vi.fn() };
const getUserMedia = vi.fn();
const onSend = vi.fn();

class Recorder {
    static isTypeSupported = (type: string) => type === 'audio/mp4';
    state = 'inactive';
    mimeType: string;
    ondataavailable?: (event: { data: Blob }) => void;
    onstop?: () => void;
    constructor(_stream: unknown, options: { mimeType: string }) {
        this.mimeType = options.mimeType;
    }
    start() {
        this.state = 'recording';
    }
    stop() {
        this.state = 'inactive';
        this.ondataavailable?.({ data: new Blob(['sound']) });
        this.onstop?.();
    }
}

beforeEach(() => {
    stubBrowser();
    getUserMedia.mockResolvedValue({ getTracks: () => [track] });
    vi.stubGlobal('navigator', Object.create(navigator, { mediaDevices: { value: { getUserMedia } } }));
    vi.stubGlobal('MediaRecorder', Recorder);
    vi.stubGlobal(
        'AudioContext',
        class {
            createAnalyser = () => ({ fftSize: 4, getByteTimeDomainData: (samples: Uint8Array) => samples.fill(160) });
            createMediaStreamSource = () => ({ connect() {} });
            close = () => Promise.resolve();
        },
    );
});

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
});

function Field({ available }: { available: boolean }) {
    return (
        <AskField
            label="Seu objetivo"
            placeholder="Conte"
            shortPlaceholder="Conte"
            dictation={useDictation(available)}
            onSend={onSend}
        />
    );
}

const show = (available = true) => renderPage(<Field available={available} />);
const speak = () => screen.getByRole('button', { name: 'Falar em vez de digitar' });
const stop = () => screen.findByRole('button', { name: 'Parar de gravar' });
const field = () => screen.getByRole('textbox', { name: 'Seu objetivo' });

describe('speaking in place of typing', () => {
    it('has no microphone without a server that understands it', () => {
        show(false);

        expect(screen.queryByRole('button', { name: 'Falar em vez de digitar' })).not.toBeInTheDocument();
    });

    it('puts what was said after what was typed, and sends nothing', async () => {
        const fetch = stubFetch({ status: 200, body: { text: 'até março' } });
        const user = userEvent.setup();
        show();
        await user.type(field(), 'Dobrar as vendas ');

        await user.click(speak());
        await waitFor(async () => expect(await stop()).toBeEnabled());
        expect(screen.getByRole('status')).toHaveTextContent('Estou ouvindo');
        await user.click(await stop());

        await waitFor(() => expect(field()).toHaveValue('Dobrar as vendas até março'));
        const [url, init] = fetch.mock.calls[0]!;
        const form = init?.body as FormData;
        const recording = form.get('recording') as Blob;
        expect([url, recording.type]).toEqual(['/dictations', 'audio/mp4']);
        expect(init?.headers).not.toHaveProperty('Content-Type');
        expect(onSend).not.toHaveBeenCalled();
        // The browser shows its sign of recording until the tracks stop.
        expect(track.stop).toHaveBeenCalled();
    });

    it('says that it is writing, and takes no other recording meanwhile', async () => {
        const { finish } = pendingFetch();
        const user = userEvent.setup();
        show();
        await user.click(speak());
        await waitFor(async () => expect(await stop()).toBeEnabled());
        await user.click(await stop());

        expect(screen.getByRole('status')).toHaveTextContent('Passando para texto');
        expect(await stop()).toBeDisabled();
        await act(async () => finish({ status: 200, body: { text: 'ok' } }));
        await waitFor(() => expect(field()).toHaveValue('ok'));
    });

    it('stops by itself at the limit', async () => {
        vi.useFakeTimers({ shouldAdvanceTime: true });
        const fetch = stubFetch({ status: 200, body: { text: 'muito' } });
        const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
        show();
        await user.click(speak());
        await waitFor(async () => expect(await stop()).toBeEnabled());

        await act(async () => vi.advanceTimersByTimeAsync((maxSeconds - 5) * 1000));
        expect(fetch).not.toHaveBeenCalled();
        await act(async () => vi.advanceTimersByTimeAsync(6000));

        expect(fetch).toHaveBeenCalledOnce();
    });

    it.each([
        [new DOMException('', 'NotAllowedError'), /bloqueou o microfone/],
        [new DOMException('', 'NotFoundError'), /Nenhum microfone encontrado/],
        [new Error('other'), /Não consegui passar sua fala/],
    ])('explains a microphone that did not open: %s', async (error, message) => {
        getUserMedia.mockRejectedValue(error);
        show();

        await userEvent.click(speak());

        expect(await screen.findByRole('alert')).toHaveTextContent(message);
        expect(field()).toBeEnabled();
    });

    it.each([
        [{ status: 200, body: { text: '' } }, /Não ouvi nada/],
        [{ status: 429, body: { code: 'maestro_unavailable', reason: 'too_many' } }, /Muitas gravações seguidas/],
        [{ status: 503, body: { code: 'maestro_unavailable', reason: 'over_budget' } }, /limite de consumo de IA/],
        [{ status: 500 }, /Não consegui passar sua fala/],
    ])('explains what the server could not write: %o', async (answer, message) => {
        stubFetch(answer);
        const user = userEvent.setup();
        show();
        await user.type(field(), 'Antes');
        await user.click(speak());
        await waitFor(async () => expect(await stop()).toBeEnabled());
        await user.click(await stop());

        expect(await screen.findByRole('alert')).toHaveTextContent(message);
        expect(field()).toHaveValue('Antes');
    });

    it('throws the recording away when the person leaves', async () => {
        const fetch = stubFetch();
        const { unmount } = show();
        await userEvent.click(speak());
        await waitFor(async () => expect(await stop()).toBeEnabled());

        unmount();

        expect(track.stop).toHaveBeenCalled();
        expect(fetch).not.toHaveBeenCalled();
    });
});
