import { vi } from 'vitest';

/** What jsdom lacks and the character and its stage ask for. */
export function stubBrowser({ reducedMotion = true, phone = false } = {}) {
    vi.stubGlobal('matchMedia', (query: string) => ({
        matches: (reducedMotion && query.includes('reduce')) || (phone && query.includes('max-width')),
        addEventListener() {},
        removeEventListener() {},
    }));
    vi.stubGlobal(
        'IntersectionObserver',
        class {
            observe() {}
            disconnect() {}
        },
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    HTMLImageElement.prototype.decode = () => Promise.resolve();
}
