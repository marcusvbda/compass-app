import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MaestroScene } from '@/components/maestro/MaestroScene';
import { paintThreads } from '@/components/maestro/paintThreads';

vi.mock('@/components/maestro/MaestroCharacter', () => ({
    MaestroCharacter: () => <div data-testid="maestro" />,
}));

function viewport(wide: boolean) {
    vi.stubGlobal('matchMedia', () => ({ matches: wide, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
}

/** Records every drawing call, as a canvas context would receive it. */
function recordingContext() {
    const calls: unknown[][] = [];
    const record =
        (name: string) =>
        (...args: unknown[]) =>
            calls.push([name, ...args]);
    const context = {
        fillStyle: '',
        globalAlpha: 1,
        fillRect: record('fillRect'),
        beginPath: record('beginPath'),
        arc: record('arc'),
        fill: record('fill'),
    };

    return { context: context as unknown as CanvasRenderingContext2D, calls };
}

afterEach(() => vi.unstubAllGlobals());

describe('MaestroScene', () => {
    it('renders the character on tablets and desktops', () => {
        viewport(true);
        vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);

        render(<MaestroScene />);

        expect(screen.getByTestId('maestro')).toBeInTheDocument();
    });

    it('renders nothing on phones, which hide it', () => {
        viewport(false);

        const { container } = render(<MaestroScene />);

        expect(container).toBeEmptyDOMElement();
    });
});

describe('paintThreads', () => {
    it('draws the same picture every time', () => {
        const first = recordingContext();
        const second = recordingContext();

        paintThreads(first.context, 'orange');
        paintThreads(second.context, 'orange');

        expect(first.calls.length).toBeGreaterThan(1000);
        expect(second.calls).toEqual(first.calls);
    });
});
