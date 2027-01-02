import { useTranslation } from 'react-i18next';
import { RequestError } from '@/components/form/RequestError';
import { Button } from '@/components/ui/Button';
import { AskField } from '@/features/conversation/AskField';
import { useDictation } from '@/features/dictation/useDictation';
import type { OpenMeeting } from '@/features/meeting/meeting';
import { useStartMeeting } from '@/features/meeting/requests';
import { OpenMeetings } from '@/features/projects/OpenMeetings';
import { ProjectList } from '@/features/projects/ProjectList';
import type { ProjectPage } from '@/features/projects/projects';
import { useUnfinished } from '@/lib/useUnfinished';

interface NextProjectProps {
    maestroName: string;
    projects: ProjectPage;
    /** The ones this person started and left. */
    meetings: OpenMeeting[];
    /** Whether the server can turn speech into text. */
    dictation: boolean;
}

/** For who runs a workspace that has projects: where a new one starts, and the ones there are. */
export function NextProject({ maestroName, projects, meetings, dictation }: NextProjectProps) {
    const { t } = useTranslation();
    const unfinished = useUnfinished();
    const voice = useDictation(dictation);
    const start = useStartMeeting();

    return (
        <main className="projects" data-listed>
            <h1>{t('nav.projects')}</h1>
            <p className="projects-lede">{t('projects.next.description', { maestro: maestroName })}</p>
            <AskField
                label={t('projects.next.field')}
                placeholder={t('projects.next.field')}
                shortPlaceholder={t('projects.next.field')}
                onSend={(goal) => start.mutate(goal)}
                sending={start.isPending}
                dictation={voice}
                error={<RequestError error={start.error} />}
            />
            {meetings.length > 0 && <OpenMeetings meetings={meetings} maestroName={maestroName} />}
            <ProjectList projects={projects} />
            <div className="projects-other">
                <p>{t('projects.owner.manualHint')}</p>
                <Button variant="secondary" onClick={() => unfinished('project-start-manual')}>
                    {t('projects.owner.manual')}
                </Button>
            </div>
        </main>
    );
}
