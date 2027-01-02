import { BellRing } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import type { AnchorProps } from '@/components/ui/GlassAnchor';
import { Menu, MenuItem } from '@/components/ui/Menu';
import { useUnfinished } from '@/lib/useUnfinished';

/** What can be done with the project as a whole. */
export function ProjectMenu({ trigger, name }: { trigger: ReactElement<AnchorProps>; name: string }) {
    const { t } = useTranslation();
    const unfinished = useUnfinished();

    return (
        <Menu label={name} align="end" trigger={trigger} defaultOpen>
            <MenuItem onSelect={() => unfinished('project-delay-alerts')}>
                <button type="button">
                    <BellRing aria-hidden />
                    {t('board.alerts')}
                </button>
            </MenuItem>
        </Menu>
    );
}
