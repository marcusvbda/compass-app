import type { ComponentProps } from 'react';
import { vi } from 'vitest';

export const replace = vi.fn();

export const visit = vi.fn((_url: string, options?: { onSuccess: () => void; onFinish: () => void }) => {
    options?.onSuccess();
    options?.onFinish();
});

export const setLayoutProps = vi.fn();

export const reload = vi.fn((options?: { only?: string[]; onFinish?: () => void }) => options?.onFinish?.());

/** What a visit is about to do, as the `before` listeners receive it. */
type Before = (event: { detail: { visit: { url: URL; method: string } } }) => boolean | undefined;

export const listeners = new Set<Before>();

export const on = vi.fn((_event: string, listener: Before) => {
    listeners.add(listener);

    return () => void listeners.delete(listener);
});

/** The title a page asked for. */
export function Head(_props: { title?: string }) {
    return null;
}

interface Workspace {
    id: number;
    name: string;
    role: string;
    accentColor?: string;
}

export const shared: {
    appName: string;
    auth: { user: { id: number; name: string } | null };
    workspace: Workspace | null;
    workspaces: Workspace[];
    canCreateWorkspace: boolean;
} = {
    appName: 'Sample',
    auth: { user: null },
    workspace: null,
    workspaces: [],
    canCreateWorkspace: false,
};

/** Stands in for `@inertiajs/react`, which needs a running app. */
export const inertia = {
    router: { visit, replace, reload, on },
    setLayoutProps,
    Head,
    usePage: () => ({ props: shared }),
    Link: (props: ComponentProps<'a'>) => <a {...props} />,
};
