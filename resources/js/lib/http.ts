/** Why a request failed, in the terms a screen reacts to. */
export type ApiFailure =
    | { kind: 'validation'; fields: Record<string, string> }
    | { kind: 'unverified' }
    | { kind: 'throttled'; seconds: number }
    | { kind: 'expired-session' }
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
    errors?: Record<string, string[]>;
}

// Read on every request: the token changes on login and logout.
function xsrfToken() {
    const prefix = 'XSRF-TOKEN=';
    const cookie = document.cookie.split('; ').find((entry) => entry.startsWith(prefix));

    return cookie ? decodeURIComponent(cookie.slice(prefix.length)) : '';
}

function failureOf(response: Response, body: ErrorBody): ApiFailure {
    const { status, headers } = response;

    if (status === 422) {
        const fields = Object.entries(body.errors ?? {}).map(([field, messages]) => [field, messages[0] ?? '']);

        return { kind: 'validation', fields: Object.fromEntries(fields) };
    }
    if (status === 429) {
        return { kind: 'throttled', seconds: Number(headers.get('Retry-After')) || 60 };
    }
    if (status === 401 || (status === 403 && headers.get('X-CSRF-Error') === 'token-mismatch')) {
        return { kind: 'expired-session' };
    }
    if (status === 403 && body.code === 'email_unverified') {
        return { kind: 'unverified' };
    }

    return { kind: 'unexpected' };
}

/** The only caller of `fetch`: a write to a session route, answered in JSON or with no content. */
export async function send<Result = void>(
    url: string,
    body?: object,
    method: 'POST' | 'PUT' | 'PATCH' | 'DELETE' = 'POST',
): Promise<Result> {
    let response: Response;
    try {
        response = await fetch(url, {
            method,
            credentials: 'same-origin',
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
                'X-XSRF-TOKEN': xsrfToken(),
            },
            body: body && JSON.stringify(body),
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
