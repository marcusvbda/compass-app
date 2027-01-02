import { useTranslation } from 'react-i18next';
import { MaestroFailure } from '@/components/maestro/MaestroFailure';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import type { ApiError } from '@/lib/http';

/**
 * A failed request that belongs to no field. Field errors and an unconfirmed
 * account are explained by the screen itself.
 */
export function RequestError({ error }: { error: ApiError | null }) {
    const { t } = useTranslation();
    const failure = error?.failure;

    if (!failure || failure.kind === 'validation' || failure.kind === 'unverified') {
        return null;
    }

    return (
        <Alert variant="error" className="mt-4">
            {failure.kind === 'throttled' && t('request.throttled', { count: failure.seconds })}
            {failure.kind === 'maestro-unavailable' && <MaestroFailure reason={failure.reason} />}
            {failure.kind === 'meeting-moved-on' && t('meeting.movedOn')}
            {failure.kind === 'plan-changed' && t('proposal.outdated')}
            {failure.kind === 'unexpected' && t('request.unexpected')}
            {failure.kind === 'expired-session' && (
                <>
                    <p>{t('request.expired')}</p>
                    <Button variant="secondary" className="mt-2" onClick={() => window.location.reload()}>
                        {t('request.reload')}
                    </Button>
                </>
            )}
            {failure.kind === 'workspace-changed' && (
                <>
                    <p>{t('request.workspaceChanged')}</p>
                    <Button variant="secondary" className="mt-2" onClick={() => window.location.assign('/')}>
                        {t('request.openWorkspace')}
                    </Button>
                </>
            )}
        </Alert>
    );
}
