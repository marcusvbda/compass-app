import { Head } from '@inertiajs/react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { OnboardingStage } from '@/features/onboarding/OnboardingStage';
import { workspaceBody, workspaceFields } from '@/features/onboarding/requests';
import { type SavedMaestro, savedValues } from '@/features/onboarding/savedMaestro';
import { type WorkspaceValues, workspaceSchema } from '@/features/onboarding/schemas';
import { useWorkspaceLogo } from '@/features/onboarding/useWorkspaceLogo';
import { WorkspaceStep } from '@/features/onboarding/WorkspaceStep';
import { SettingsFrame, SettingsPanel } from '@/features/settings/SettingsFrame';
import { useSettingsForm } from '@/features/settings/useSettingsForm';
import { useAccent } from '@/lib/accent';
import { useMediaQuery } from '@/lib/useMediaQuery';
import { settingsFrame } from '@/layouts/settings/settingsFrame';

interface SavedWorkspace {
    name: string;
    color: string;
    about: string;
    logoColor: string | null;
    logoUrl: string | null;
}

export default function Workspace({ settings, maestro }: { settings: SavedWorkspace; maestro: SavedMaestro }) {
    const { t } = useTranslation();
    const formId = useId();
    const phone = useMediaQuery('(max-width: 767px)');
    const { logoUrl, ...saved } = settings;
    const form = useSettingsForm(workspaceSchema, { ...saved, logo: undefined } as WorkspaceValues, {
        url: '/settings/workspace',
        body: workspaceBody,
        names: workspaceFields,
        settle: (values) => ({ ...values, logo: undefined }),
    });
    const logo = useWorkspaceLogo(form.values, logoUrl, form.set);
    const [character] = useState(() => savedValues(maestro));
    // The page shows the color as it is chosen, before it is saved.
    useAccent(form.values.color);

    return (
        <SettingsFrame
            save={{
                form: formId,
                dirty: form.dirty,
                saving: form.save.isPending,
                saved: form.save.isSuccess,
                error: form.save.error,
            }}
        >
            <Head title={t('settings.title')} />
            <SettingsPanel
                title={t('settings.workspace.title')}
                description={t('settings.workspace.description')}
                aside={
                    !phone && (
                        <OnboardingStage
                            step="workspace"
                            accent={form.values.color}
                            maestro={character}
                            onEyes={() => undefined}
                            name={maestro.name}
                            line={t('onboarding.workspace.say.color')}
                        />
                    )
                }
            >
                <WorkspaceStep
                    id={formId}
                    values={form.values}
                    errors={form.errors}
                    logo={logo.picture}
                    busy={form.save.isPending}
                    onChange={logo.change}
                    onBlur={form.validateField}
                    onSubmit={form.submit}
                />
            </SettingsPanel>
        </SettingsFrame>
    );
}

Workspace.layout = settingsFrame;
