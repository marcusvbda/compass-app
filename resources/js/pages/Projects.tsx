import { Head, usePage } from '@inertiajs/react';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import type { OpenMeeting } from '@/features/meeting/meeting';
import { AwaitingProject } from '@/features/projects/AwaitingProject';
import { FirstProject } from '@/features/projects/FirstProject';
import { AppLayout } from '@/layouts/app/AppLayout';
import { defaultAccent } from '@/lib/accent';
import { prepareToasts } from '@/lib/notify';
import { manages } from '@/lib/role';
import type { SharedProps } from '@/types/page';

/** All of it is sent only to who runs the workspace. */
interface ProjectsProps {
    maestroName?: string;
    meetings?: OpenMeeting[];
    dictation?: boolean;
}

/** The projects of the workspace, of which there are none yet. */
export default function Projects({ maestroName = '', meetings = [], dictation = false }: ProjectsProps) {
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
                <FirstProject
                    key={workspace.id}
                    maestroName={maestroName}
                    accent={accent}
                    meetings={meetings}
                    dictation={dictation}
                />
            ) : (
                <AwaitingProject key={workspace?.id} hasPhoto={Boolean(auth.user?.avatarUrl)} accent={accent} />
            )}
        </>
    );
}

Projects.layout = [AppLayout];
