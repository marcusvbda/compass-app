import { Link } from '@inertiajs/react';
import { Plus } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import type { AnchorProps } from '@/components/ui/GlassAnchor';
import { Menu, MenuChoice, MenuChoices, MenuItem, MenuSeparator } from '@/components/ui/Menu';
import { WorkspaceMark } from '@/features/workspace/WorkspaceMark';
import type { WorkspaceAccess } from '@/types/page';

interface WorkspaceMenuProps {
    trigger: ReactElement<AnchorProps>;
    current: WorkspaceAccess;
    workspaces: WorkspaceAccess[];
    canCreate: boolean;
    onChoose: (id: number) => void;
    defaultOpen: boolean;
}

/** The person's workspaces, and the way to one of their own. */
export function WorkspaceMenu({ trigger, current, workspaces, canCreate, onChoose, defaultOpen }: WorkspaceMenuProps) {
    const { t } = useTranslation();

    return (
        <Menu label={t('workspaces.label')} trigger={trigger} defaultOpen={defaultOpen}>
            <MenuChoices value={String(current.id)} onChange={(value) => onChoose(Number(value))}>
                {workspaces.map((item) => (
                    <MenuChoice key={item.id} value={String(item.id)}>
                        <WorkspaceMark workspace={item} />
                        <span className="grid min-w-0">
                            <span className="truncate font-medium">{item.name}</span>
                            <span className="text-xs text-muted">
                                {t(item.role === 'owner' ? 'workspaces.owner' : 'workspaces.guest')}
                            </span>
                        </span>
                    </MenuChoice>
                ))}
            </MenuChoices>
            {canCreate && (
                <>
                    <MenuSeparator />
                    <MenuItem>
                        <Link href="/onboarding">
                            <Plus aria-hidden className="size-4 shrink-0 text-brand" />
                            {t('workspaces.create')}
                        </Link>
                    </MenuItem>
                </>
            )}
        </Menu>
    );
}
