import { usePage } from '@inertiajs/react';
import { LogOut } from 'lucide-react';
import { LazyMotion, MotionConfig } from 'motion/react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AppLogo } from '@/components/brand/AppLogo';
import { Button } from '@/components/ui/Button';
import type { SharedProps } from '@/types/page';

const motionFeatures = () => import('@/features/onboarding/motionFeatures').then((loaded) => loaded.default);

interface SignOutButtonProps {
    loading: boolean;
    disabled?: boolean;
    onClick: () => void;
}

export function SignOutButton({ loading, disabled, onClick }: SignOutButtonProps) {
    const { t } = useTranslation();

    return (
        <Button variant="ghost" loading={loading} disabled={disabled} onClick={onClick}>
            <LogOut aria-hidden className="size-4" />
            <span className="max-md:sr-only">{t('auth.logout')}</span>
        </Button>
    );
}

interface SetupFrameProps {
    /** Beside the logo: what the screen is about. */
    context?: ReactNode;
    /** Where the person is: the wizard's steps, or the settings' sections. */
    navigation: ReactNode;
    actions: ReactNode;
    /** The bar below the panel. */
    footer?: ReactNode;
    /** The panel, and any dialog. */
    children: ReactNode;
}

/** The screen of the onboarding and of the settings: a top bar, one panel, and a bottom bar. */
export function SetupFrame({ context, navigation, actions, footer, children }: SetupFrameProps) {
    const { appName } = usePage<SharedProps & Record<string, unknown>>().props;

    return (
        <LazyMotion features={motionFeatures} strict>
            <MotionConfig reducedMotion="user">
                <div className="onboarding">
                    <header className="onboarding-topbar">
                        <div className="onboarding-topbar-start">
                            <AppLogo name={appName} />
                            {context}
                        </div>
                        {navigation}
                        <div className="flex items-center justify-self-end">{actions}</div>
                    </header>
                    {children}
                    {footer && <footer className="onboarding-bottombar">{footer}</footer>}
                </div>
            </MotionConfig>
        </LazyMotion>
    );
}
