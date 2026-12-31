import { Link, usePage } from '@inertiajs/react';
import { ArrowLeft, Bot, Building2, Check, CircleUserRound, Gauge, type LucideIcon, Users } from 'lucide-react';
import { type ReactNode, type Ref, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { RequestError } from '@/components/form/RequestError';
import { Button } from '@/components/ui/Button';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { Dialog } from '@/components/ui/Dialog';
import { useLogout } from '@/features/auth/useLogout';
import { SetupFrame, SignOutButton } from '@/features/onboarding/SetupFrame';
import { useLeaveGuard } from '@/features/settings/useLeaveGuard';
import { useWorkspaceAccess } from '@/features/workspace/useWorkspaceAccess';
import { WorkspaceSwitcher } from '@/features/workspace/WorkspaceSwitcher';
import type { ApiError } from '@/lib/http';
import { prepareToasts } from '@/lib/notify';
import type { SharedProps } from '@/types/page';

export type Section = 'workspace' | 'maestro' | 'autonomy' | 'team' | 'account';

const sections: { name: Section; icon: LucideIcon; ownerOnly: boolean }[] = [
    { name: 'workspace', icon: Building2, ownerOnly: true },
    { name: 'maestro', icon: Bot, ownerOnly: true },
    { name: 'autonomy', icon: Gauge, ownerOnly: true },
    { name: 'team', icon: Users, ownerOnly: true },
    { name: 'account', icon: CircleUserRound, ownerOnly: false },
];

/** The bar of a section saved as a whole. */
export interface SaveState {
    /** The form the button submits. */
    form: string;
    dirty: boolean;
    saving: boolean;
    saved: boolean;
    error: ApiError | null;
}

interface SettingsFrameProps {
    section: Section;
    /** Without it, each part of the section saves itself. */
    save?: SaveState;
    children: ReactNode;
}

/** The screen of the settings: the sections above, one panel, and the bar that saves it. */
export function SettingsFrame({ section, save, children }: SettingsFrameProps) {
    const { workspace } = usePage<SharedProps & Record<string, unknown>>().props;
    const { t } = useTranslation();
    const logout = useLogout();
    const guard = useLeaveGuard(save?.dirty ?? false);
    const owner = workspace?.role === 'owner';
    useWorkspaceAccess();
    // Fetched while the person edits, so that the toast comes as soon as something is saved.
    useEffect(() => void prepareToasts(), []);

    return (
        <>
            <SetupFrame
                context={<WorkspaceSwitcher confirm={guard.confirm} onFailure={guard.rearm} />}
                navigation={
                    <nav aria-label={t('settings.nav')} className="settings-nav">
                        <ul>
                            {sections
                                .filter((item) => owner || !item.ownerOnly)
                                .map(({ name, icon: Icon }) => (
                                    <li key={name}>
                                        <Link
                                            href={`/settings/${name}`}
                                            aria-current={name === section ? 'page' : undefined}
                                        >
                                            <Icon aria-hidden />
                                            {t(`settings.sections.${name}`)}
                                        </Link>
                                    </li>
                                ))}
                        </ul>
                    </nav>
                }
                actions={
                    <>
                        <ButtonLink href="/" variant="ghost" className="min-h-11 px-3 text-sm">
                            <ArrowLeft aria-hidden className="size-4" />
                            <span className="max-xl:sr-only">{t('settings.back')}</span>
                        </ButtonLink>
                        <SignOutButton
                            loading={logout.isPending}
                            disabled={logout.isPending}
                            onClick={() => logout.mutate()}
                        />
                    </>
                }
                footer={
                    save && (
                        <>
                            <div>
                                <p role="status" className="flex items-center gap-2.5 text-sm text-muted">
                                    {save.saved && !save.dirty && (
                                        <Check aria-hidden className="size-4.5 text-success" />
                                    )}
                                    {t(save.dirty ? 'settings.unsaved' : 'settings.upToDate')}
                                </p>
                                <RequestError error={save.error ?? logout.error} />
                            </div>
                            <Button
                                type="submit"
                                form={save.form}
                                loading={save.saving}
                                disabled={!save.dirty}
                                className="min-w-44 max-md:w-full"
                            >
                                {t('settings.save')}
                            </Button>
                        </>
                    )
                }
            >
                {children}
            </SetupFrame>

            <Dialog
                open={guard.leaving}
                onClose={guard.stay}
                title={t('settings.leave.title')}
                description={t('settings.leave.description')}
                closeLabel={t('settings.close')}
                footer={
                    <>
                        <Button variant="secondary" onClick={guard.stay}>
                            {t('settings.leave.stay')}
                        </Button>
                        <Button onClick={guard.leave}>{t('settings.leave.confirm')}</Button>
                    </>
                }
            />
        </>
    );
}

interface SettingsPanelProps {
    title: string;
    description: string;
    heading?: Ref<HTMLHeadingElement>;
    /** Below the description, beside the form: the preview, or who this is about. */
    aside?: ReactNode;
    children: ReactNode;
}

/** Two halves: what the section is about, and its fields. */
export function SettingsPanel({ title, description, heading, aside, children }: SettingsPanelProps) {
    return (
        <main className="onboarding-panel">
            <section className="onboarding-lead">
                <h1
                    ref={heading}
                    tabIndex={-1}
                    className="relative z-10 text-[1.75rem] leading-tight font-medium text-balance outline-none"
                >
                    {title}
                </h1>
                <p className="relative z-10 mt-2 max-w-[46ch] font-[350] text-muted">{description}</p>
                {aside}
            </section>
            <div className="onboarding-form">{children}</div>
        </main>
    );
}
