import { Check, CircleDashed } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Fact, Line, TurnKind } from '@/features/meeting/meeting';
import { PlanLine } from '@/features/meeting/plan/PlanLine';
import { usePlanWords } from '@/features/meeting/plan/usePlanWords';

export interface PlanProps {
    facts: Fact[];
    line: Line;
    asking: TurnKind | undefined;
    /** The plan as it was, when what is shown is a change. */
    before?: { facts: Fact[]; line: Line };
}

/** The ones of before that the change takes away. */
function dropped({ facts, before }: PlanProps) {
    return (before?.facts ?? []).filter((old) => !facts.some((fact) => fact.key === old.key && fact.text === old.text));
}

/** What is known of the plan so far: what was confirmed, and the way to the end. Never tasks. */
export function PlanStrip(props: PlanProps) {
    const { facts, line, asking, before } = props;
    const { t } = useTranslation();
    const words = usePlanWords(line, asking);
    const shown = [...dropped(props).map((fact) => ({ ...fact, state: 'discarded' as const })), ...facts];

    return (
        <section className="plan-strip" aria-label={t('meeting.plan.title')}>
            <div className="plan-facts">
                <h2>{t('meeting.plan.title')}</h2>
                <ul>
                    {asking === 'close' && !before ? (
                        <li data-state="confirmed" data-new>
                            <Check aria-hidden strokeWidth={2.5} />
                            {t('meeting.plan.ready')}
                        </li>
                    ) : (
                        shown.map((fact) => (
                            <li
                                key={`${fact.key}-${fact.state}`}
                                data-state={fact.state}
                                data-new={fact.new || undefined}
                            >
                                {fact.state === 'confirmed' && <Check aria-hidden strokeWidth={2.5} />}
                                {fact.state === 'open' && <CircleDashed aria-hidden />}
                                {fact.state === 'discarded' ? <s>{fact.text}</s> : fact.text}
                                {words.fact(fact) && <small>{words.fact(fact)}</small>}
                            </li>
                        ))
                    )}
                </ul>
            </div>
            <PlanLine line={line} asking={asking} before={before?.line} />
        </section>
    );
}
