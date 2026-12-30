import { usePage } from '@inertiajs/react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AppLogo } from '@/components/brand/AppLogo';
import { AuthBackdrop } from '@/layouts/auth/AuthBackdrop';
import { AuthHeadline } from '@/layouts/auth/AuthHeadline';
import { AuthWeave } from '@/layouts/auth/AuthWeave';
import type { SharedProps } from '@/types/page';

interface AuthLayoutProps {
    /** The decorative scene beside the form. */
    character?: ReactNode;
    /** The page's card. */
    children: ReactNode;
}

/**
 * The shared frame of the authentication pages. The form comes first in reading
 * order, and the style sheet places each part.
 */
export function AuthLayout({ character, children }: AuthLayoutProps) {
    const { appName } = usePage<SharedProps & Record<string, unknown>>().props;
    const { t } = useTranslation();

    return (
        <div className="auth">
            <div className="auth-stage">
                <AuthWeave />
                <AppLogo name={appName} className="auth-logo" />
                <main className="auth-card">{children}</main>
                <AuthHeadline text={t('auth.layout.headline')} />
                <p className="auth-lede">{t('auth.layout.lede')}</p>
                {character && (
                    <div aria-hidden className="auth-scene">
                        {character}
                    </div>
                )}
                <AuthBackdrop
                    milestones={[
                        [t('auth.layout.milestones.work.first'), t('auth.layout.milestones.work.second')],
                        [t('auth.layout.milestones.deadlines.first'), t('auth.layout.milestones.deadlines.second')],
                        [t('auth.layout.milestones.decisions.first'), t('auth.layout.milestones.decisions.second')],
                    ]}
                />
            </div>
        </div>
    );
}
