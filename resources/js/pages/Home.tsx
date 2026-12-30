import { usePage } from '@inertiajs/react';
import { AppLogo } from '@/components/brand/AppLogo';
import type { SharedProps } from '@/types/page';

export default function Home() {
    const { appName } = usePage<SharedProps & Record<string, unknown>>().props;

    return (
        <main className="flex min-h-screen items-center justify-center px-6">
            <h1>
                <AppLogo name={appName} size="lg" />
            </h1>
        </main>
    );
}
