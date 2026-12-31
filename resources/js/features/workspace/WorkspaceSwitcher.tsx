import { usePage } from '@inertiajs/react';
import { ChevronsUpDown } from 'lucide-react';
import { type ComponentProps, lazy, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { RequestError } from '@/components/form/RequestError';
import { Button } from '@/components/ui/Button';
import { useSwitchWorkspace } from '@/features/workspace/useSwitchWorkspace';
import { WorkspaceMark } from '@/features/workspace/WorkspaceMark';
import type { SharedProps, WorkspaceAccess } from '@/types/page';

// Most people have nowhere to go, and do not pay for the menu.
const WorkspaceMenu = lazy(() =>
    import('@/features/workspace/WorkspaceMenu').then((loaded) => ({ default: loaded.WorkspaceMenu })),
);

/** The workspace's logo and name, as the bar shows them. */
function Identity({ workspace }: { workspace: WorkspaceAccess }) {
    return (
        <>
            <WorkspaceMark workspace={workspace} />
            <span className="max-w-40 truncate text-light max-md:max-w-24">{workspace.name}</span>
        </>
    );
}

type TriggerProps = Pick<ComponentProps<typeof Button>, 'loading' | 'onClick' | 'underlay'> & {
    workspace: WorkspaceAccess;
};

/** Whatever opens the menu gives it the rest of its properties. */
function Trigger({ workspace, ...props }: TriggerProps) {
    const { t } = useTranslation();

    return (
        <Button {...props} variant="ghost" className="max-w-full px-3 [&>span]:max-w-full">
            {/* Text rather than a label, which would have to hold the logo's initials. */}
            <span className="sr-only">{t('workspaces.current', { name: workspace.name })}</span>
            <span aria-hidden className="flex min-w-0 items-center gap-2">
                <Identity workspace={workspace} />
                <ChevronsUpDown className="size-4 shrink-0" />
            </span>
        </Button>
    );
}

interface WorkspaceSwitcherProps {
    /** Runs the change, or asks first when it would lose something. */
    confirm: (change: () => void) => void;
    /** The change did not happen after all. */
    onFailure: () => void;
}

/** The workspace in use, and the way to the person's others, when there is anywhere to go. */
export function WorkspaceSwitcher({ confirm, onFailure }: WorkspaceSwitcherProps) {
    const { workspace, workspaces, canCreateWorkspace } = usePage<SharedProps & Record<string, unknown>>().props;
    const change = useSwitchWorkspace();
    // A press that comes before the menu is kept, and opens it once it arrives.
    const [asked, setAsked] = useState(false);

    if (!workspace) {
        return null;
    }
    if (workspaces.length < 2 && !canCreateWorkspace) {
        return (
            <p className="flex min-w-0 items-center gap-2 px-3 text-sm font-medium">
                <Identity workspace={workspace} />
            </p>
        );
    }

    const choose = (id: number) => {
        if (id !== workspace.id) {
            confirm(() => change.mutate(id, { onError: onFailure }));
        }
    };

    return (
        <div className="relative min-w-0">
            <Suspense fallback={<Trigger workspace={workspace} onClick={() => setAsked(true)} />}>
                <WorkspaceMenu
                    trigger={<Trigger workspace={workspace} loading={change.isPending} />}
                    current={workspace}
                    workspaces={workspaces}
                    canCreate={canCreateWorkspace}
                    onChoose={choose}
                    defaultOpen={asked}
                />
            </Suspense>
            {change.isError && (
                <div className="absolute top-full left-0 z-40 w-72 max-w-[calc(100vw-2rem)]">
                    <RequestError error={change.error} />
                </div>
            )}
        </div>
    );
}
