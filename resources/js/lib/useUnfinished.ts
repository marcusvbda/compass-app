import { useTranslation } from 'react-i18next';
import { notify } from '@/lib/notify';
import type { Unfinished } from '@/lib/unfinished';

/** Says that what was asked for is not implemented yet. Only what the registry lists can be. */
export function useUnfinished() {
    const { t } = useTranslation();

    return (_item: Unfinished) => void notify.info(t('unfinished.message'));
}
