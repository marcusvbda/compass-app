import { Head, usePage } from '@inertiajs/react';
import { Fragment, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { AwaitingProject } from '@/features/projects/AwaitingProject';
import { FirstProject } from '@/features/projects/FirstProject';
import { ProjectsOverview, type ProjectsOverviewProps } from '@/features/projects/list/ProjectsOverview';
import { AppLayout } from '@/layouts/app/AppLayout';
import { defaultAccent } from '@/lib/accent';
import { prepareToasts } from '@/lib/notify';
import { manages } from '@/lib/role';
import type { SharedProps } from '@/types/page';

interface ProjectsProps extends Omit<ProjectsOverviewProps, 'manages' | 'channel' | 'dictation'> {
    /** This and the next are sent only to who runs the workspace. */
    maestroName?: string;
    dictation?: boolean;
}

/** The projects of the workspace that the person may see, or the way to the first one. */
export default function Projects({ maestroName = '', dictation = false, ...list }: ProjectsProps) {
    const { auth, workspace } = usePage<SharedProps & Record<string, unknown>>().props;
    const { t } = useTranslation();
    const accent = workspace?.accentColor || defaultAccent;
    const runs = manages(workspace?.role);
    // Fetched after the screen, so that the first toast is not late.
    useEffect(() => void prepareToasts(), []);

    const screen = () => {
        if (list.counts.total > 0) {
            const channel = `workspaces.${workspace?.id}.${runs ? 'setup' : `members.${auth.user?.id}`}`;

            return <ProjectsOverview {...list} manages={runs} channel={channel} dictation={dictation} />;
        }

        return runs ? (
            <FirstProject maestroName={maestroName} accent={accent} dictation={dictation} />
        ) : (
            <AwaitingProject hasPhoto={Boolean(auth.user?.avatarUrl)} accent={accent} />
        );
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
