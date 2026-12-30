import { usePage } from '@inertiajs/react';
import { LogOut } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppLogo } from '@/components/brand/AppLogo';
import { RequestError } from '@/components/form/RequestError';
import { Button } from '@/components/ui/Button';
import { useLogout } from '@/features/auth/useLogout';
import type { SharedProps } from '@/types/page';

export default function Home() {
    const { appName } = usePage<SharedProps & Record<string, unknown>>().props;
    const { t } = useTranslation();
    const logout = useLogout();

    return (
        <div className="flex min-h-screen flex-col">
            <header className="flex justify-end p-4">
                <Button variant="ghost" loading={logout.isPending} onClick={() => logout.mutate()}>
                    <LogOut aria-hidden className="size-4" />
                    {t('auth.logout')}
                </Button>
            </header>
            <main className="flex flex-1 flex-col items-center justify-center px-6 pb-20">
                <h1>
                    <AppLogo name={appName} size="lg" />
                </h1>
                <div className="max-w-sm">
                    <RequestError error={logout.error} />
                </div>
            </main>
        </div>
    );
}
