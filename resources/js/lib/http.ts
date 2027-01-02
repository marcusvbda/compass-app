import { pageWorkspace } from '@/lib/pageWorkspace';
import { socketId } from '@/lib/socket';
import { xsrfToken } from '@/lib/xsrf';

/** Why the maestro gave no answer: the reasons of the server's `aiwork`. */
const maestroReasons = ['too_many', 'over_budget', 'invalid', 'timed_out', 'unavailable'] as const;
export type MaestroReason = (typeof maestroReasons)[number];

/** The reason the server gave, or the general one for a word this page does not know. */
export function maestroReason(reason: string | undefined): MaestroReason {
    return maestroReasons.find((known) => known === reason) ?? 'unavailable';
}

/** Why a request failed, in the terms a screen reacts to. */
type ApiFailure =
    | { kind: 'validation'; fields: Record<string, string> }
    | { kind: 'unverified' }
    | { kind: 'throttled'; seconds: number }
    | { kind: 'expired-session' }
    /** The session moved to another workspace than the page's. */
    | { kind: 'workspace-changed' }
    | { kind: 'maestro-unavailable'; reason: MaestroReason }
    /** Another tab, or an earlier click, already took the meeting further. */
    | { kind: 'meeting-moved-on' }
    /** Someone left, or days went by, since the plan was opened. */
    | { kind: 'plan-changed' }
    | { kind: 'unexpected' };

export class ApiError extends Error {
    readonly failure: ApiFailure;

    constructor(failure: ApiFailure) {
        super(failure.kind);
        this.name = 'ApiError';
        this.failure = failure;
    }
}

interface ErrorBody {
    code?: string;
    reason?: string;
    errors?: Record<string, string[]>;
}

function failureOf(response: Response, body: ErrorBody): ApiFailure {
    const { status, headers } = response;

    if (status === 422) {
        const fields = Object.entries(body.errors ?? {}).map(([field, messages]) => [field, messages[0] ?? '']);

        return { kind: 'validation', fields: Object.fromEntries(fields) };
    }
    // Before the limits of the routes, which have the same status.
    if (body.code === 'maestro_unavailable') {
        return { kind: 'maestro-unavailable', reason: maestroReason(body.reason) };
    }
    if (status === 429) {
        return { kind: 'throttled', seconds: Number(headers.get('Retry-After')) || 60 };
    }
    if (status === 401 || (status === 403 && headers.get('X-CSRF-Error') === 'token-mismatch')) {
        return { kind: 'expired-session' };
    }
    if (status === 409 && body.code === 'workspace_changed') {
        return { kind: 'workspace-changed' };
    }
    if (status === 409 && body.code === 'meeting_moved_on') {
        return { kind: 'meeting-moved-on' };
    }
    if (status === 409 && body.code === 'plan_changed') {
        return { kind: 'plan-changed' };
    }
    if (status === 403 && body.code === 'email_unverified') {
        return { kind: 'unverified' };
    }

    return { kind: 'unexpected' };
}

/**
 * The only caller of `fetch`: a write to a session route, answered in JSON or
 * with no content. The body goes as JSON, or as a form when it carries a file.
 */
export async function send<Result = void>(
    url: string,
    body?: object,
    method: 'POST' | 'PUT' | 'PATCH' | 'DELETE' = 'POST',
): Promise<Result> {
    // Lets the server leave this tab out of the events its own request causes.
    const socket = socketId();
    // Lets the server refuse a change meant for a workspace the session has left.
    const workspace = pageWorkspace();
    const form = body instanceof FormData;
    let response: Response;
    try {
        response = await fetch(url, {
            method,
            credentials: 'same-origin',
            headers: {
                Accept: 'application/json',
                // The browser names the type of a form, with the boundary it chose.
                ...(!form && { 'Content-Type': 'application/json' }),
                'X-XSRF-TOKEN': xsrfToken(),
                ...(socket && { 'X-Socket-ID': socket }),
                ...(workspace && { 'X-Workspace-ID': String(workspace) }),
            },
            body: form ? body : body && JSON.stringify(body),
        });
    } catch {
        throw new ApiError({ kind: 'unexpected' });
    }

    const data: unknown = response.headers.get('Content-Type')?.includes('application/json')
        ? await response.json().catch(() => undefined)
        : undefined;

    if (!response.ok) {
        throw new ApiError(failureOf(response, (data ?? {}) as ErrorBody));
    }

    return data as Result;
}
