import { Check } from 'lucide-react';
import type { ReactNode, Ref } from 'react';
import { useTranslation } from 'react-i18next';
import { RequestError } from '@/components/form/RequestError';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import type { ApiError } from '@/lib/http';
import { useUnsavedChanges } from '@/lib/useLeaveGuard';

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
    /** Without it, each part of the section saves itself. */
    save?: SaveState;
    children: ReactNode;
}

/** A section of the settings: one panel, and the bar that saves it. */
export function SettingsFrame({ save, children }: SettingsFrameProps) {
    const { t } = useTranslation();
    useUnsavedChanges(save?.dirty ?? false);

    return (
        <div className="shell-content">
            {children}
            {save && (
                <footer className="onboarding-bottombar">
                    <div>
                        <p role="status" className="flex items-center gap-2.5 text-sm text-muted">
                            {save.saved && !save.dirty && <Check aria-hidden className="size-4.5 text-success" />}
                            {t(save.dirty ? 'settings.unsaved' : 'settings.upToDate')}
                        </p>
                        <RequestError error={save.error} />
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
                </footer>
            )}
        </div>
    );
}

interface SettingsPanelProps {
    title: string;
    description: string;
    heading?: Ref<HTMLHeadingElement>;
    /** Beside the title: what tells who this is about. */
    badge?: ReactNode;
    /** For a section with nothing to show beside its fields: one above the other. */
    column?: boolean;
    /** Below the description, beside the form: the preview, or who this is about. */
    aside?: ReactNode;
    children: ReactNode;
}

/** What the section is about, and its fields: in two halves, or in one centered column. */
export function SettingsPanel({ title, description, heading, badge, column, aside, children }: SettingsPanelProps) {
    return (
        <main className={cn('onboarding-panel', column && 'settings-column')}>
            <section className="onboarding-lead">
                <div
                    className={cn(
                        'relative z-10 flex min-w-0 flex-wrap items-center gap-3',
                        column && 'justify-center',
                    )}
                >
                    <h1
                        ref={heading}
                        tabIndex={-1}
                        className="text-[1.75rem] leading-tight font-medium text-balance outline-none"
                    >
                        {title}
                    </h1>
                    {badge}
                </div>
                <p className="relative z-10 mt-2 max-w-[46ch] font-[350] text-muted">{description}</p>
                {aside}
            </section>
            <div className="onboarding-form">{children}</div>
        </main>
    );
}
