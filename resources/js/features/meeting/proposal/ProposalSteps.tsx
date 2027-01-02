import { useTranslation } from 'react-i18next';
import { isChange, type Proposal } from '@/features/meeting/proposal/proposal';
import { dayText } from '@/lib/day';
import { firstName } from '@/lib/personName';
import { useStretch } from '@/lib/useStretch';

/** The plan on a phone: one thing after the other, down to the deadline. */
export function ProposalSteps({ plan }: { plan: Proposal }) {
    const { t, i18n } = useTranslation();
    const { stretch } = useStretch();
    const comparing = isChange(plan);
    const nameOf = (id: number) => {
        const person = plan.people.find((other) => other.id === id);

        return person?.name ? firstName(person.name) : t('proposal.nobody');
    };
    const steps = [
        ...plan.tasks.map((task) => ({ kind: 'task' as const, ...task })),
        ...plan.dropped.map((task) => ({
            kind: 'dropped' as const,
            before: null,
            critical: false,
            changed: true,
            ...task,
        })),
        ...plan.absences.map((absence) => ({
            kind: 'absence' as const,
            key: `away-${absence.person}-${absence.start}`,
            title: absence.reason,
            before: null,
            critical: false,
            changed: absence.new,
            ...absence,
        })),
    ].sort((a, b) => a.start.localeCompare(b.start) || Number(b.critical) - Number(a.critical));

    return (
        <ol className="plan-sheet-line steps" aria-label={t('proposal.timeline')}>
            <li data-today data-settled data-same={comparing || undefined}>
                <b>{t('proposal.start')}</b>
                <small>{dayText(plan.start, i18n.language)}</small>
            </li>
            {steps.map((step) => (
                <li
                    key={`${step.kind}-${step.key}`}
                    data-kind={step.kind}
                    data-settled={step.critical || undefined}
                    data-same={(comparing && !step.changed) || undefined}
                >
                    {step.kind === 'dropped' ? (
                        <b>
                            <s>{step.title}</s>
                        </b>
                    ) : (
                        <b>{step.title}</b>
                    )}
                    <small>
                        {step.before && (
                            <>
                                <span className="sr-only">{t('proposal.before')} </span>
                                <s>{stretch(step.before)}</s> <span className="sr-only">{t('proposal.now')} </span>
                            </>
                        )}
                        <span data-now={step.before ? true : undefined}>
                            {step.kind === 'dropped' ? t('proposal.dropped') : stretch(step)}
                        </span>
                        <span>{nameOf(step.person)}</span>
                    </small>
                </li>
            ))}
            <li data-end data-firm data-settled>
                <b>{dayText(plan.deadline, i18n.language, { today: plan.start })}</b>
                <small>{plan.label}</small>
            </li>
        </ol>
    );
}
