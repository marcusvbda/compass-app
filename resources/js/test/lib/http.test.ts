import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, send } from '@/lib/http';
import { providePageWorkspace } from '@/lib/pageWorkspace';
import { stubFetch } from '../support/app';

afterEach(() => vi.unstubAllGlobals());

const failure = (status: number, body?: object, headers?: Record<string, string>) => {
    stubFetch({ status, body, headers });

    return send('/login', {}).then(
        () => undefined,
        (error: ApiError) => error.failure,
    );
};

describe('send', () => {
    it('asks for JSON and reads the CSRF cookie on every request', async () => {
        const fetch = stubFetch({}, {});

        document.cookie = 'XSRF-TOKEN=first%3D';
        await send('/logout');
        document.cookie = 'XSRF-TOKEN=rotated';
        await send('/login', { email: 'a@b.co' });

        expect(fetch.mock.calls[0]).toEqual([
            '/logout',
            {
                method: 'POST',
                credentials: 'same-origin',
                headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-XSRF-TOKEN': 'first=' },
                body: undefined,
            },
        ]);
        expect(fetch.mock.calls[1]?.[1]).toMatchObject({
            headers: { 'X-XSRF-TOKEN': 'rotated' },
            body: '{"email":"a@b.co"}',
        });
    });

    it('names the workspace of the page, and tells when the session has left it', async () => {
        const fetch = stubFetch({});
        providePageWorkspace(7);
        await send('/settings/workspace', {}, 'PUT');
        providePageWorkspace(undefined);

        expect(fetch.mock.calls[0]?.[1]?.headers).toMatchObject({ 'X-Workspace-ID': '7' });
        await expect(failure(409, { code: 'workspace_changed' })).resolves.toEqual({ kind: 'workspace-changed' });
        await expect(failure(409)).resolves.toEqual({ kind: 'unexpected' });
    });

    it('leaves a form with a file as the browser writes it', async () => {
        const fetch = stubFetch({});
        const form = new FormData();
        form.append('recording', new Blob(['sound']));

        await send('/dictations', form);

        expect(fetch.mock.calls[0]?.[1]?.body).toBe(form);
        expect(fetch.mock.calls[0]?.[1]?.headers).not.toHaveProperty('Content-Type');
    });

    it('tells why the maestro cannot answer, and when a meeting has moved on', async () => {
        await expect(failure(503, { code: 'maestro_unavailable', reason: 'over_budget' })).resolves.toEqual({
            kind: 'maestro-unavailable',
            reason: 'over_budget',
        });
        await expect(failure(503, { code: 'maestro_unavailable', reason: 'new one' })).resolves.toEqual({
            kind: 'maestro-unavailable',
            reason: 'unavailable',
        });
        await expect(failure(409, { code: 'meeting_moved_on' })).resolves.toEqual({ kind: 'meeting-moved-on' });
        await expect(failure(409, { code: 'plan_changed' })).resolves.toEqual({ kind: 'plan-changed' });
    });

    it('returns the JSON of a successful answer', async () => {
        stubFetch({ status: 202, body: { retry_after: 60 } });

        await expect(send('/email/verification-notification', {})).resolves.toEqual({ retry_after: 60 });
    });

    it('keeps the first message of each invalid field', async () => {
        await expect(failure(422, { errors: { email: ['one', 'two'] } })).resolves.toEqual({
            kind: 'validation',
            fields: { email: 'one' },
        });
    });

    it('says how long to wait when limited', async () => {
        await expect(failure(429, { message: 'x' }, { 'Retry-After': '42' })).resolves.toEqual({
            kind: 'throttled',
            seconds: 42,
        });
        await expect(failure(429)).resolves.toEqual({ kind: 'throttled', seconds: 60 });
    });

    it('tells an expired session from a refusal', async () => {
        await expect(failure(403, {}, { 'X-CSRF-Error': 'token-mismatch' })).resolves.toEqual({
            kind: 'expired-session',
        });
        await expect(failure(401)).resolves.toEqual({ kind: 'expired-session' });
        await expect(failure(403, { code: 'email_unverified' })).resolves.toEqual({ kind: 'unverified' });
        await expect(failure(403)).resolves.toEqual({ kind: 'unexpected' });
        await expect(failure(500)).resolves.toEqual({ kind: 'unexpected' });
    });

    it('reports a request that never arrived', async () => {
        vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));

        await expect(send('/login')).rejects.toEqual(new ApiError({ kind: 'unexpected' }));
    });
});
