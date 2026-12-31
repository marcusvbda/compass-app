import { lazy, Suspense, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { loadToasts, toastsWanted } from '@/lib/notify';

const GlassToaster = lazy(() => loadToasts().then((loaded) => ({ default: loaded.GlassToaster })));

/** Where the toasts of `notify` stand. Once, at the root of the application. */
export function Toaster() {
    const { t } = useTranslation();
    const wanted = useSyncExternalStore(toastsWanted.subscribe, toastsWanted.current, () => false);

    return (
        wanted && (
            <Suspense>
                <GlassToaster
                    // The page stays still: a toast must not bend what is being read.
                    gather={false}
                    aria-label={t('toast.region')}
                    title={t('toast.region')}
                    labels={{ less: t('toast.less'), clear: t('toast.clear'), close: t('toast.close') }}
                />
            </Suspense>
        )
    );
}
