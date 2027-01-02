import { ClipboardCheck, Forward, PackageCheck } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import type { AnchorProps } from '@/components/ui/GlassAnchor';
import { Menu, MenuItem } from '@/components/ui/Menu';
import { useUnfinished } from '@/lib/useUnfinished';

interface TaskMenuProps {
    trigger: ReactElement<AnchorProps>;
    title: string;
    /** The person looking is the one who does it. */
    own: boolean;
    manages: boolean;
}

/** What can be done with a task, for who does it and for who runs the workspace. */
export function TaskMenu({ trigger, title, own, manages }: TaskMenuProps) {
    const { t } = useTranslation();
    const unfinished = useUnfinished();

    return (
        <Menu label={title} align="end" trigger={trigger} defaultOpen>
            <MenuItem onSelect={() => unfinished('task-move')}>
                <button type="button">
                    <Forward aria-hidden />
                    {t('board.task.move')}
                </button>
            </MenuItem>
            {own && (
                <MenuItem onSelect={() => unfinished('task-deliver')}>
                    <button type="button">
                        <PackageCheck aria-hidden />
                        {t('board.task.deliver')}
                    </button>
                </MenuItem>
            )}
            {manages && (
                <MenuItem onSelect={() => unfinished('task-review')}>
                    <button type="button">
                        <ClipboardCheck aria-hidden />
                        {t('board.task.review')}
                    </button>
                </MenuItem>
            )}
        </Menu>
    );
}
