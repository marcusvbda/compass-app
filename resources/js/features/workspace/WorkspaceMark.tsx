import { Avatar } from '@/components/ui/Avatar';
import { defaultAccent } from '@/lib/accent';
import { cn } from '@/lib/cn';
import type { WorkspaceAccess } from '@/types/page';

/** A workspace's logo, beside its name. */
export function WorkspaceMark({ workspace, className }: { workspace: WorkspaceAccess; className?: string }) {
    return (
        <Avatar
            name={workspace.name}
            seed={workspace.name}
            color={workspace.logoColor || workspace.accentColor || defaultAccent}
            photo={workspace.logoUrl}
            className={cn('size-7 text-[0.6875rem]', className)}
        />
    );
}
