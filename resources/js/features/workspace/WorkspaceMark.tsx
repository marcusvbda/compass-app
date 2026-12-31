import { defaultAccent } from '@/lib/accent';
import type { WorkspaceAccess } from '@/types/page';

/** A workspace's color, beside its name. */
export function WorkspaceMark({ workspace }: { workspace: WorkspaceAccess }) {
    return (
        <span
            aria-hidden
            className="size-2.5 shrink-0 rounded-full"
            style={{ backgroundColor: workspace.accentColor || defaultAccent }}
        />
    );
}
