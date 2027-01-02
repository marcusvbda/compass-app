import { Check, ChevronDown, ChevronUp, CircleDashed, Pencil } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { type CSSProperties, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import type { PlanProps } from '@/features/meeting/plan/PlanStrip';
import { usePlanWords } from '@/features/meeting/plan/usePlanWords';

interface PlanSheetProps extends PlanProps {
    disabled: boolean;
    /** Without it, the answers are not changed anymore. */
    onRevise?: (turnId: number) => void;
}

/** The plan on a phone: a strip within reach of the thumb, which opens the whole of it. */
export function PlanSheet({ facts, line, asking, disabled, onRevise }: PlanSheetProps) {
    const { t } = useTranslation();
    const [open, setOpen] = useState(false);
    const words = usePlanWords(line, asking);
    const confirmed = facts.filter((fact) => fact.state === 'confirmed').length;
    const end = line.end?.at ?? 1;
    // What comes after the day that was asked for stays after it.
    const steps = [...line.milestones, { key: null, at: end }].sort((a, b) => a.at - b.at || (a.key === null ? 1 : -1));

    return (
        <Dialog.Root open={open} onOpenChange={setOpen}>
            <Dialog.Trigger className="plan-tab">
                <span className="plan-tab-words">
                    <b>{t('meeting.plan.title')}</b>
                    <span>
                        {t('meeting.plan.confirmed', { count: confirmed })}
                        <ChevronUp aria-hidden />
                    </span>
                </span>
                <span aria-hidden className="plan-tab-line" style={{ '--lit': line.lit } as CSSProperties}>
                    {line.milestones.map((milestone) => (
                        <i
                            key={milestone.key}
                            data-settled={milestone.settled || undefined}
                            style={{ left: `${milestone.at * 100}%` }}
                        />
                    ))}
                    <i data-end data-firm={line.end?.firm || undefined} style={{ left: `${end * 100}%` }} />
                </span>
                <span aria-hidden className="plan-tab-ends">
                    <span>{t('meeting.plan.today')}</span>
                    <span>{words.end}</span>
                </span>
            </Dialog.Trigger>
            <Dialog.Portal>
                <Dialog.Content className="plan-sheet" aria-describedby={undefined}>
                    <div className="plan-sheet-head">
                        <Dialog.Title>{t('meeting.plan.title')}</Dialog.Title>
                        <Dialog.Close asChild>
                            <Button variant="ghost" size="icon" aria-label={t('meeting.plan.close')}>
                                <ChevronDown aria-hidden />
                            </Button>
                        </Dialog.Close>
                    </div>
                    <ul className="plan-sheet-facts">
                        {facts
                            .filter((fact) => fact.state !== 'discarded')
                            .map((fact) => (
                                <li key={fact.key} data-state={fact.state}>
                                    {fact.state === 'confirmed' ? (
                                        <Check aria-hidden strokeWidth={2.5} />
                                    ) : (
                                        <CircleDashed aria-hidden />
                                    )}
                                    <span>
                                        {fact.text}
                                        {words.fact(fact) && <small>{words.fact(fact)}</small>}
                                    </span>
                                    {onRevise && fact.state === 'confirmed' && (
                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            aria-label={t('meeting.change', { topic: fact.text })}
                                            disabled={disabled}
                                            onClick={() => {
                                                setOpen(false);
                                                onRevise(fact.turnId);
                                            }}
                                        >
                                            <Pencil aria-hidden />
                                        </Button>
                                    )}
                                </li>
                            ))}
                    </ul>
                    <ol className="plan-sheet-line">
                        <li data-today data-settled>
                            <b>{t('meeting.plan.today')}</b>
                        </li>
                        {steps.map((step) =>
                            'label' in step ? (
                                <li key={step.key} data-settled={step.settled || undefined}>
                                    <b>{step.label}</b>
                                    <small>
                                        {words.milestone(step) ??
                                            (step.path ||
                                                (step.heaviest
                                                    ? t('meeting.plan.heaviest')
                                                    : !step.settled && t('meeting.plan.later')))}
                                    </small>
                                </li>
                            ) : (
                                <li key="end" data-end data-firm={line.end?.firm || undefined}>
                                    <b>{words.end}</b>
                                    <small>{words.endNote}</small>
                                </li>
                            ),
                        )}
                    </ol>
                    <Dialog.Close asChild>
                        <Button variant="secondary" size="lg" className="w-full">
                            {t('meeting.plan.back')}
                        </Button>
                    </Dialog.Close>
                </Dialog.Content>
            </Dialog.Portal>
        </Dialog.Root>
    );
}
