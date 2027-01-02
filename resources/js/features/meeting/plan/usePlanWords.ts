import { useTranslation } from 'react-i18next';
import type { Fact, Line, Milestone, TurnKind } from '@/features/meeting/meeting';
import { dayText } from '@/lib/day';

/** What the strip says of the facts, the marks, and the end, the same in its two drawings. */
export function usePlanWords(line: Line, asking: TurnKind | undefined) {
    const { t, i18n } = useTranslation();
    const { end, today } = line;

    return {
        end: end?.date ? dayText(end.date, i18n.language, { today }) : end?.said || t('meeting.plan.noEnd'),
        endNote:
            asking === 'deadline'
                ? t('meeting.plan.asked')
                : end?.label || t(end ? 'meeting.plan.end' : 'meeting.plan.willAsk'),
        /** Undefined for a fact that is settled. */
        fact: ({ state, deciding }: Fact) =>
            state === 'open' ? t(deciding ? 'meeting.plan.deciding' : 'meeting.plan.next') : undefined,
        milestone: ({ late }: Milestone) => (late > 0 ? t('meeting.plan.late', { count: late }) : undefined),
    };
}
