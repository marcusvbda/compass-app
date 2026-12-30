import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { vi } from 'vitest';

/** Renders a page as the app does, with a query client of its own. */
export function renderPage(page: ReactElement, client = new QueryClient()) {
    return { client, ...render(<QueryClientProvider client={client}>{page}</QueryClientProvider>) };
}

/** A device with, or without, a mouse. */
export function stubPointer(fine: boolean) {
    vi.stubGlobal('matchMedia', () => ({ matches: fine, addEventListener() {}, removeEventListener() {} }));
}

interface Answer {
    status?: number;
    body?: object;
    headers?: Record<string, string>;
}

export function response({ status = 204, body, headers = {} }: Answer = {}) {
    return new Response(body ? JSON.stringify(body) : null, {
        status,
        headers: body ? { 'Content-Type': 'application/json', ...headers } : headers,
    });
}

/** Replaces `fetch` with one that gives each request the next answer. */
export function stubFetch(...answers: Answer[]) {
    const fetch = vi.fn<typeof globalThis.fetch>();
    for (const answer of answers) {
        fetch.mockResolvedValueOnce(response(answer));
    }
    vi.stubGlobal('fetch', fetch);

    return fetch;
}

/** A request that stays in flight until `finish` is called. */
export function pendingFetch() {
    const { promise, resolve } = Promise.withResolvers<Response>();
    const fetch = vi.fn<typeof globalThis.fetch>().mockReturnValue(promise);
    vi.stubGlobal('fetch', fetch);

    return { fetch, finish: (answer?: Answer) => resolve(response(answer)) };
}

export function sentBody(fetch: ReturnType<typeof stubFetch>, call = 0): unknown {
    return JSON.parse(fetch.mock.calls[call]?.[1]?.body as string);
}
