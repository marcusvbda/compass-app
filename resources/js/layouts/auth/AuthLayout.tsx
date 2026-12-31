import { usePage } from '@inertiajs/react';
import { lazy, type ReactNode, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { AppLogo } from '@/components/brand/AppLogo';
import { type SceneName, sceneFor, scenes } from '@/features/auth/scenes';
import type { LinkState } from '@/features/auth/useConfirmEmail';
import { AuthBackdrop } from '@/layouts/auth/AuthBackdrop';
import { AuthHeadline } from '@/layouts/auth/AuthHeadline';
import { AuthWeave } from '@/layouts/auth/AuthWeave';
import type { SharedProps } from '@/types/page';

// Decoration, loaded apart so that it never delays the form.
const MaestroScene = lazy(async () => ({ default: (await import('@/components/maestro/MaestroScene')).MaestroScene }));

/** The shared props, and what a page's scene depends on. */
type PageProps = SharedProps &
    Record<string, unknown> & { state?: LinkState; valid?: boolean; offer?: { state: string } };

interface AuthLayoutProps {
    /** Set by a page whose scene changes without a visit. */
    scene?: SceneName;
    /** The decorative scene beside the form. The maestro by default. */
    character?: ReactNode;
    /** The page's card. */
    children: ReactNode;
}

/**
 * The shared frame of the authentication pages. The form comes first in reading
 * order, and the style sheet places each part.
 */
export function AuthLayout({ scene, character, children }: AuthLayoutProps) {
    const { component, props } = usePage<PageProps>();
    const { appName } = props;
    const { headline, lede, mood } = scenes[scene ?? sceneFor(component, props)];
    const artwork = character === undefined ? <MaestroScene mood={mood} /> : character;
    const { t } = useTranslation();

    return (
        <div className="auth">
            <div className="auth-stage">
                <AuthWeave />
                <AppLogo name={appName} className="auth-logo" />
                <main className="auth-card">{children}</main>
                <AuthHeadline text={t(headline)} />
                <p className="auth-lede">{t(lede)}</p>
                {artwork && (
                    <div aria-hidden className="auth-scene">
                        <Suspense>{artwork}</Suspense>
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
