import { useTranslation } from 'react-i18next';
import { AmountField } from '@/components/ui/AmountField';
import { Button } from '@/components/ui/Button';
import { ClosingAnswer } from '@/features/meeting/answers/ClosingAnswer';
import { DateAnswer } from '@/features/meeting/answers/DateAnswer';
import { DeadlineAnswer } from '@/features/meeting/answers/DeadlineAnswer';
import { GoalSentence } from '@/features/meeting/answers/GoalSentence';
import { OptionsAnswer } from '@/features/meeting/answers/OptionsAnswer';
import { PersonAnswer } from '@/features/meeting/answers/PersonAnswer';
import { SplitAnswer } from '@/features/meeting/answers/SplitAnswer';
import type { AnswerValue, Meeting, Turn } from '@/features/meeting/meeting';
import type { AnswerBody } from '@/features/meeting/requests';

interface TurnAnswerProps {
    meeting: Meeting;
    turn: Turn;
    value: AnswerValue;
    onChange: (value: AnswerValue) => void;
    /** Sends at once, for what has no button apart. */
    onSend: (body: AnswerBody) => void;
    /** Goes back to an answer. 0 is the goal. */
    onRevise: (turnId: number) => void;
    /** Opens the durations, to correct them. */
    onCorrect: () => void;
    sending: boolean;
}

/** The control for what the turn asks. */
export function TurnAnswer({ meeting, turn, value, onChange, onSend, onRevise, onCorrect, sending }: TurnAnswerProps) {
    const { t } = useTranslation();
    const first = meeting.topics.length <= 1;
    const control = { disabled: sending };

    return (
        <>
            {first && (turn.kind === 'number' || turn.kind === 'yes_no') && <GoalSentence goal={meeting.goal} />}
            {turn.kind === 'number' && turn.number && (
                <div className="number">
                    <AmountField
                        {...control}
                        size="lg"
                        label={turn.question}
                        unit={turn.number.unit}
                        value={value.number}
                        min={turn.number.min}
                        max={turn.number.max}
                        onChange={(number) => onChange({ number })}
                    />
                    <p>{t('meeting.number.hint')}</p>
                </div>
            )}
            {turn.kind === 'options' && turn.options && (
                <OptionsAnswer
                    {...control}
                    label={turn.question}
                    options={turn.options}
                    goal={meeting.goal}
                    value={value}
                    onChange={onChange}
                />
            )}
            {turn.kind === 'date' && turn.calendar && (
                <DateAnswer
                    {...control}
                    calendar={turn.calendar}
                    value={value.date}
                    onChange={(date) => onChange({ date })}
                    onCorrect={onCorrect}
                />
            )}
            {turn.kind === 'person' && turn.people && (
                <PersonAnswer
                    {...control}
                    label={turn.question}
                    people={turn.people}
                    value={value.person}
                    onChange={(person) => onChange({ person })}
                />
            )}
            {turn.kind === 'split' && turn.split && (
                <SplitAnswer
                    {...control}
                    split={turn.split}
                    value={value.number}
                    onChange={(number) => onChange({ number })}
                    onAlternative={(text) => onSend({ text, spoken: false })}
                />
            )}
            {turn.kind === 'yes_no' && (
                <div className="yes-no">
                    {([true, false] as const).map((yes) => (
                        <Button
                            {...control}
                            key={String(yes)}
                            variant="secondary"
                            loading={sending && value.yes === yes}
                            onClick={() => {
                                onChange({ yes });
                                onSend({ yes });
                            }}
                        >
                            {t(yes ? 'meeting.yes' : 'meeting.no')}
                        </Button>
                    ))}
                </div>
            )}
            {turn.kind === 'deadline' && turn.shortage && (
                <DeadlineAnswer
                    {...control}
                    shortage={turn.shortage}
                    today={meeting.line.today}
                    sending={sending}
                    onChoose={(way) => onSend({ way })}
                    onCorrect={onCorrect}
                />
            )}
            {turn.kind === 'close' && turn.summary && (
                <ClosingAnswer {...control} lines={turn.summary} today={meeting.line.today} onChange={onRevise} />
            )}
        </>
    );
}
