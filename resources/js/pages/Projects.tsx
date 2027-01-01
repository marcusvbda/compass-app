import { Head, usePage } from '@inertiajs/react';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { AwaitingProject } from '@/features/projects/AwaitingProject';
import { FirstProject } from '@/features/projects/FirstProject';
import { AppLayout } from '@/layouts/app/AppLayout';
import { defaultAccent } from '@/lib/accent';
import { prepareToasts } from '@/lib/notify';
import { manages } from '@/lib/role';
import type { SharedProps } from '@/types/page';

/** The projects of the workspace, of which there are none yet. `maestroName` is sent to who runs the workspace. */
export default function Projects({ maestroName = '' }: { maestroName?: string }) {
    const { auth, workspace } = usePage<SharedProps & Record<string, unknown>>().props;
    const { t } = useTranslation();
    const accent = workspace?.accentColor || defaultAccent;
    // Fetched after the screen, so that the first toast is not late.
    useEffect(() => void prepareToasts(), []);

    return (
        <>
            <Head title={t('nav.projects')} />
            {workspace && manages(workspace.role) ? (
                // What was typed for one workspace does not follow the person to another.
                <FirstProject key={workspace.id} maestroName={maestroName} accent={accent} />
            ) : (
                <AwaitingProject key={workspace?.id} hasPhoto={Boolean(auth.user?.avatarUrl)} accent={accent} />
            )}
        </>
    );
}

Projects.layout = [AppLayout];
