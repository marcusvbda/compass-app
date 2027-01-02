import { useTranslation } from 'react-i18next';
import { isChange, type Proposal } from '@/features/meeting/proposal/proposal';
import { capitalized, dayText } from '@/lib/day';
import { useNumberWord } from '@/lib/useNumberWord';

/** The two sentences over the plan: what comes of it, and what cannot slip. Every number in them is the server's. */
export function useProposalWords(plan: Proposal) {
    const { t, i18n } = useTranslation();
    const numberWord = useNumberWord();
    const deadline = dayText(plan.deadline, i18n.language, { today: plan.start });

    if (plan.change?.status === 'ready') {
        const changed = plan.tasks.filter((task) => task.changed).length + plan.dropped.length;
        const same = plan.tasks.filter((task) => !task.changed).length;

        return {
            title: capitalized(
                t('proposal.change.title', { count: changed, number: numberWord(changed), day: deadline }),
                i18n.language,
            ),
            note: isChange(plan)
                ? t('proposal.change.note', { speech: plan.speech, count: same, number: numberWord(same) })
                : plan.speech,
        };
    }
    const people = plan.people.filter((person) => person.id !== 0).length;
    const tasks = plan.tasks.length;

    return {
        title: t('proposal.title', {
            count: people,
            label: plan.label,
            day: deadline,
            people: t('count.people', { count: people, number: numberWord(people) }),
            tasks: t('count.tasks', { count: tasks, number: numberWord(tasks) }),
        }),
        note:
            plan.slack === 0 && plan.tasks.every((task) => task.critical)
                ? t('proposal.noteAll', { task: plan.heaviest })
                : t('proposal.note', { count: plan.slack, task: plan.heaviest, number: numberWord(plan.slack) }),
    };
}
