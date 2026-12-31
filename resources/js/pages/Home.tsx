import { Link } from '@inertiajs/react';
import { useTranslation } from 'react-i18next';

export default function Home() {
    const { t } = useTranslation();

    return (
        <main className="shell-content grid place-items-center">
            {/* As the browser draws it. */}
            <Link href="/settings" as="button" type="button" className="[all:revert]">
                {t('settings.title')}
            </Link>
        </main>
    );
}
