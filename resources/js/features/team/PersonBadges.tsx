import { BriefcaseBusiness, Crown, ShieldCheck, UserRound } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/Badge';
import { manages, type WorkspaceRole } from '@/lib/role';

const icons = { owner: Crown, admin: ShieldCheck, operator: UserRound };

interface PersonBadgesProps {
    role: WorkspaceRole;
    /** What an operator is called in the team. Whoever runs the workspace is its administrator. */
    position: string | null | undefined;
}

/** What someone may do in the workspace, and what they are in its team. */
export function PersonBadges({ role, position }: PersonBadgesProps) {
    const { t } = useTranslation();
    const Icon = icons[role];
    const title = manages(role) ? t('team.administrator') : position;

    return (
        <span className="flex max-w-full min-w-0 flex-wrap gap-1.5">
            <Badge icon={<Icon aria-hidden />} className="max-w-full">
                <span className="sr-only">{t('team.badges.role')} </span>
                <span className="truncate">{t(`team.roles.${role}`)}</span>
            </Badge>
            {title && (
                <Badge icon={<BriefcaseBusiness aria-hidden />} tone="neutral" className="max-w-full">
                    <span className="sr-only">{t('team.badges.position')} </span>
                    <span className="truncate">{title}</span>
                </Badge>
            )}
        </span>
    );
}
