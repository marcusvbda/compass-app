import { CalendarOff } from 'lucide-react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import type { AnchorProps } from '@/components/ui/GlassAnchor';
import { Menu, MenuItem } from '@/components/ui/Menu';
import { useUnfinished } from '@/lib/useUnfinished';

/** What can be done about someone of the team, besides editing and removing them. */
export function PersonOptions({ trigger, name }: { trigger: ReactElement<AnchorProps>; name: string }) {
    const { t } = useTranslation();
    const unfinished = useUnfinished();

    return (
        <Menu label={name} align="end" trigger={trigger} defaultOpen>
            <MenuItem onSelect={() => unfinished('team-absences')}>
                <button type="button">
                    <CalendarOff aria-hidden />
                    {t('team.absences')}
                </button>
            </MenuItem>
        </Menu>
    );
}
