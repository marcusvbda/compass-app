import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { RequestError } from '@/components/form/RequestError';
import { Button } from '@/components/ui/Button';
import { AskField } from '@/features/conversation/AskField';
import { useDictation } from '@/features/dictation/useDictation';
import type { OpenMeeting } from '@/features/meeting/meeting';
import { useStartMeeting } from '@/features/meeting/requests';
import { Land } from '@/features/projects/Land';
import { OpenMeetings } from '@/features/projects/OpenMeetings';
import type { LandHandle } from '@/features/projects/useLand';
import { useUnfinished } from '@/lib/useUnfinished';

interface FirstProjectProps {
    maestroName: string;
    accent: string;
    /** The ones this person started and left. */
    meetings: OpenMeeting[];
    /** Whether the server can turn speech into text. */
    dictation: boolean;
}

/** For who runs the workspace and has no project yet: the question is the page, and the way leaves from the field. */
export function FirstProject({ maestroName, accent, meetings, dictation }: FirstProjectProps) {
    const { t } = useTranslation();
    const unfinished = useUnfinished();
    const voice = useDictation(dictation);
    const start = useStartMeeting();
    const land = useRef<LandHandle>(null);

    return (
        <main className="projects" data-role="owner">
            <h1>{t('projects.owner.title')}</h1>
            <p className="projects-lede">{t('projects.owner.description', { maestro: maestroName })}</p>
            <Land ref={land} variant="ask" accent={accent} />
            <AskField
                label={t('projects.owner.field')}
                placeholder={t('projects.owner.example')}
                shortPlaceholder={t('projects.owner.shortExample')}
                onSend={(goal) => start.mutate(goal)}
                sending={start.isPending}
                dictation={voice}
                onType={() => land.current?.spark()}
                error={<RequestError error={start.error} />}
            />
            {meetings.length > 0 && <OpenMeetings meetings={meetings} maestroName={maestroName} />}
            <div className="projects-other">
                <p>{t('projects.owner.manualHint')}</p>
                <Button variant="secondary" onClick={() => unfinished('project-start-manual')}>
                    {t('projects.owner.manual')}
                </Button>
            </div>
        </main>
    );
}
