import { Head } from '@inertiajs/react';
import { useTranslation } from 'react-i18next';

const knownStatuses = ['403', '404', '429', '503'] as const;

export default function Error({ error }: { error: { status: number } }) {
    const { t } = useTranslation();
    const status = knownStatuses.find((known) => known === String(error.status)) ?? 'default';

    return (
        <main className="flex min-h-screen flex-col items-center justify-center gap-3 px-6 text-center">
            {/* The server titles error pages with the English reason phrase. */}
            <Head title={t(`errors.${status}.title`)} />
            <p className="text-sm font-medium">{error.status}</p>
            <h1 className="text-2xl font-medium">{t(`errors.${status}.title`)}</h1>
            <p>{t(`errors.${status}.message`)}</p>
            <a className="underline underline-offset-4" href="/">
                {t('errors.home')}
            </a>
        </main>
    );
}
