import { Head, usePage } from '@inertiajs/react';
import { Fragment, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import type { OpenMeeting } from '@/features/meeting/meeting';
import { AwaitingProject } from '@/features/projects/AwaitingProject';
import { FirstProject } from '@/features/projects/FirstProject';
import { NextProject } from '@/features/projects/NextProject';
import { ProjectList } from '@/features/projects/ProjectList';
import type { ProjectPage } from '@/features/projects/projects';
import { AppLayout } from '@/layouts/app/AppLayout';
import { defaultAccent } from '@/lib/accent';
import { prepareToasts } from '@/lib/notify';
import { manages } from '@/lib/role';
import type { SharedProps } from '@/types/page';

interface ProjectsProps {
    projects: ProjectPage;
    /** This and the rest are sent only to who runs the workspace. */
    maestroName?: string;
    meetings?: OpenMeeting[];
    dictation?: boolean;
}

/** The projects of the workspace that the person may see, or the way to the first one. */
export default function Projects({ projects, maestroName = '', meetings = [], dictation = false }: ProjectsProps) {
    const { auth, workspace } = usePage<SharedProps & Record<string, unknown>>().props;
    const { t } = useTranslation();
    const accent = workspace?.accentColor || defaultAccent;
    // Fetched after the screen, so that the first toast is not late.
    useEffect(() => void prepareToasts(), []);

    const screen = () => {
        const some = projects.data.length > 0;
        if (workspace && manages(workspace.role)) {
            const own = { maestroName, meetings, dictation };

            return some ? <NextProject {...own} projects={projects} /> : <FirstProject {...own} accent={accent} />;
        }
        if (some) {
            return (
                <main className="projects" data-listed>
                    <h1>{t('nav.projects')}</h1>
                    <ProjectList projects={projects} />
                </main>
            );
        }

        return <AwaitingProject hasPhoto={Boolean(auth.user?.avatarUrl)} accent={accent} />;
    };

    return (
        <>
            <Head title={t('nav.projects')} />
            {/* What was typed for one workspace does not follow the person to another. */}
            <Fragment key={workspace?.id}>{screen()}</Fragment>
        </>
    );
}

Projects.layout = [AppLayout];
