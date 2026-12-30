import type { ComponentProps } from 'react';
import { vi } from 'vitest';

export const replace = vi.fn();

export const visit = vi.fn((_url: string, options: { onSuccess: () => void; onFinish: () => void }) => {
    options.onSuccess();
    options.onFinish();
});

export const setLayoutProps = vi.fn();

/** The title a page asked for. */
export function Head(_props: { title?: string }) {
    return null;
}

export const shared: {
    appName: string;
    auth: { user: { id: number; name: string } | null };
    workspace: { id: number; name: string; role: string; accentColor?: string } | null;
} = {
    appName: 'Sample',
    auth: { user: null },
    workspace: null,
};

/** Stands in for `@inertiajs/react`, which needs a running app. */
export const inertia = {
    router: { visit, replace },
    setLayoutProps,
    Head,
    usePage: () => ({ props: shared }),
    Link: (props: ComponentProps<'a'>) => <a {...props} />,
};
