import { useTranslation } from 'react-i18next';
import { RequestError } from '@/components/form/RequestError';
import { Button } from '@/components/ui/Button';
import { AskField } from '@/features/conversation/AskField';
import { useDictation } from '@/features/dictation/useDictation';
import { useStartMeeting } from '@/features/meeting/requests';
import { useUnfinished } from '@/lib/useUnfinished';

/** Where the next project starts, at the foot of the ones there are. */
export function NextGoal({ dictation }: { dictation: boolean }) {
    const { t } = useTranslation();
    const unfinished = useUnfinished();
    const voice = useDictation(dictation);
    const start = useStartMeeting();

    return (
        <div className="ask-foot" data-beside>
            <AskField
                label={t('projects.next.field')}
                placeholder={t('projects.next.field')}
                shortPlaceholder={t('projects.next.field')}
                onSend={(goal) => start.mutate(goal)}
                sending={start.isPending}
                dictation={voice}
                error={<RequestError error={start.error} />}
            />
            <Button variant="ghost" onClick={() => unfinished('project-start-manual')}>
                {t('projects.owner.manual')}
            </Button>
        </div>
    );
}
