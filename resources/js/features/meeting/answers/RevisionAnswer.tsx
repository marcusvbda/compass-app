import { Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import type { AnswerValue, Line, Revision, Topic } from '@/features/meeting/meeting';
import { dayText } from '@/lib/day';

interface RevisionAnswerProps {
    revision: Revision;
    /** The subject being changed. Without one, it is the goal. */
    topic: Topic | undefined;
    goal: string;
    /** The subject the meeting was at, which has no answer yet. */
    current: string | undefined;
    /** As it is now, to say what the change does to the time to spare. */
    line: Line;
    disabled: boolean;
    /** Goes back to choosing, from this value. */
    onChooseAgain: (value: AnswerValue) => void;
}

/** What a change does, before it is made: what stays, what falls, and what it does to the count. */
export function RevisionAnswer({ revision, topic, goal, current, line, disabled, onChooseAgain }: RevisionAnswerProps) {
    const { t, i18n } = useTranslation();
    const options = topic?.turn?.options;
    const before = topic?.answer?.text ?? goal;
    const slack = revision.line?.slack;
    const end = revision.line?.end?.date;

    return (
        <div className="revision">
            {options && revision.value.option !== undefined ? (
                <ul className="revision-options">
                    {options.map((option, index) => {
                        const chosen = index === revision.value.option;
                        const previous = index === topic?.value.option;

                        return (
                            <li key={option.label}>
                                <button
                                    type="button"
                                    aria-pressed={chosen}
                                    data-previous={(previous && !chosen) || undefined}
                                    disabled={disabled}
                                    onClick={() => onChooseAgain({ option: index, number: option.amount?.suggested })}
                                >
                                    <b>{option.label}</b>
                                    {previous && <span>{t('meeting.revision.said', { answer: before })}</span>}
                                    {chosen && (
                                        <i className="choice-check" aria-hidden>
                                            <Check strokeWidth={3} />
                                        </i>
                                    )}
                                </button>
                            </li>
                        );
                    })}
                </ul>
            ) : (
                <dl className="revision-change">
                    <div>
                        <dt>{t('meeting.revision.before')}</dt>
                        <dd>
                            <s>{before}</s>
                        </dd>
                    </div>
                    <div>
                        <dt>{t('meeting.revision.now')}</dt>
                        <dd>{revision.answer.text}</dd>
                    </div>
                    <Button variant="secondary" disabled={disabled} onClick={() => onChooseAgain(revision.value)}>
                        {t('meeting.revision.again')}
                    </Button>
                </dl>
            )}
            {(revision.later.length > 0 || current) && (
                <section>
                    <h2>{t('meeting.revision.later')}</h2>
                    <dl className="revision-later">
                        {revision.later.map((later) => (
                            <div key={later.turnId}>
                                <dt>{later.topic}</dt>
                                <dd>
                                    {later.keeps ? <b>{later.text}</b> : <s>{later.text}</s>}
                                    <span>
                                        {later.note ||
                                            t(later.keeps ? 'meeting.revision.keeps' : 'meeting.revision.falls')}
                                    </span>
                                </dd>
                            </div>
                        ))}
                        {current && (
                            <div>
                                <dt>{current}</dt>
                                <dd>
                                    <b data-current>{t('meeting.revision.current')}</b>
                                    <span>
                                        {t(
                                            revision.currentHolds
                                                ? 'meeting.revision.currentKeeps'
                                                : 'meeting.revision.currentFalls',
                                        )}
                                    </span>
                                </dd>
                            </div>
                        )}
                    </dl>
                </section>
            )}
            {revision.short && end ? (
                <Alert>
                    {t('meeting.revision.short', { day: dayText(end, i18n.language, { today: line.today }) })}
                </Alert>
            ) : (
                typeof slack === 'number' &&
                slack !== line.slack && (
                    <p className="revision-slack">{t('meeting.revision.slack', { count: slack })}</p>
                )
            )}
        </div>
    );
}
