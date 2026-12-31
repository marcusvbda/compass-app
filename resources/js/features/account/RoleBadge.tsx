import { usePage } from '@inertiajs/react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/Badge';
import type { SharedProps } from '@/types/page';

/** What the signed-in person is in the workspace in use: its owner, or their position in the team. */
export function RoleBadge() {
    const { workspace } = usePage<SharedProps & Record<string, unknown>>().props;
    const { t } = useTranslation();
    const label = workspace?.role === 'owner' ? t('settings.account.owner') : workspace?.position;

    if (!label) {
        return null;
    }

    return (
        <Badge className="max-w-full">
            <span className="truncate">{label}</span>
        </Badge>
    );
}
