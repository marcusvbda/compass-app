import { usePage } from '@inertiajs/react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { TextLink } from '@/components/ui/TextLink';
import type { MaestroReason } from '@/lib/http';
import { manages } from '@/lib/role';
import type { SharedProps } from '@/types/page';

/** The way to what the workspace used, for who may see it. */
function UsageLink() {
    const { workspace } = usePage<SharedProps & Record<string, unknown>>().props;
    const { t } = useTranslation();

    return workspace && manages(workspace.role) ? (
        <p className="mt-2">
            <TextLink href="/settings/usage" className="underline">
                {t('maestro.seeUsage')}
            </TextLink>
        </p>
    ) : null;
}

/** Why the maestro gave no answer. `children` says what became of what the person wrote. */
export function MaestroFailure({ reason, children }: { reason: MaestroReason; children?: ReactNode }) {
    const { t } = useTranslation();

    return (
        <>
            <p>
                {t(`maestro.unavailable.${reason}`)}
                {children && <> {children}</>}
            </p>
            {reason === 'over_budget' && <UsageLink />}
        </>
    );
}
