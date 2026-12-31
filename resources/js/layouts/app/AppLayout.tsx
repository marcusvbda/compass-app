import { usePage } from '@inertiajs/react';
import type { ReactNode } from 'react';
import { useWorkspaceAccess } from '@/features/workspace/useWorkspaceAccess';
import { useAccent } from '@/lib/accent';
import type { SharedProps } from '@/types/page';

/** The frame of the signed-in application, themed with the current workspace's accent. */
export function AppLayout({ children }: { children: ReactNode }) {
    const { workspace } = usePage<SharedProps & Record<string, unknown>>().props;
    useAccent(workspace?.accentColor);
    useWorkspaceAccess();

    return children;
}
