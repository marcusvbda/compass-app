import { ArrowRight, Check, Repeat } from 'lucide-react';
import { RadioGroup } from 'radix-ui';
import { useTranslation } from 'react-i18next';
import { AmountField } from '@/components/ui/AmountField';
import { RewrittenGoal } from '@/features/meeting/answers/GoalSentence';
import type { AnswerValue, Meeting, TurnOption } from '@/features/meeting/meeting';

/** More than any real count, and as many digits as the field shows. */
const maxMeasure = 999_999_999;

interface MeasureProps {
    label: string;
    value: AnswerValue;
    disabled: boolean;
    onChange: (value: AnswerValue) => void;
}

/** From where to where a number should go. Who does not know leaves both empty. */
function Measure({ label, value, disabled, onChange }: MeasureProps) {
    const { t } = useTranslation();
    const number = (end: 'from' | 'to') => (
        <label>
            {t(`meeting.options.${end}`)}
            <input
                type="text"
                inputMode="numeric"
                autoComplete="off"
                aria-label={t(`meeting.options.${end}Label`, { measure: label })}
                value={value[end] ?? ''}
                disabled={disabled}
                maxLength={String(maxMeasure).length}
                style={{ width: `${Math.max(2, String(value[end] ?? '').length) + 2}ch` }}
                onChange={(event) => {
                    const digits = event.target.value.replace(/\D/g, '');
                    onChange({ ...value, [end]: digits ? Number(digits) : undefined });
                }}
            />
        </label>
    );
    const known = value.from !== undefined || value.to !== undefined;

    return (
        <div className="choice-extra">
            <div>
                <p>{label}</p>
                <button
                    type="button"
                    className="talk-link"
                    disabled={disabled || !known}
                    onClick={() => onChange({ option: value.option })}
                >
                    {t('meeting.options.unknown')}
                </button>
            </div>
            <div className="measure">
                {number('from')}
                <ArrowRight aria-hidden />
                {number('to')}
            </div>
        </div>
    );
}

interface OptionsAnswerProps {
    label: string;
    options: TurnOption[];
    goal: Meeting['goal'];
    value: AnswerValue;
    disabled: boolean;
    onChange: (value: AnswerValue) => void;
}

/** A few ways to go, each with what it does to the plan. */
export function OptionsAnswer({ label, options, goal, value, disabled, onChange }: OptionsAnswerProps) {
    const chosen = options[value.option ?? -1];
    const rewrites = options.some((option) => option.goal);
    const unknown = value.from === undefined && value.to === undefined;

    return (
        <>
            {rewrites && (
                <RewrittenGoal
                    goal={goal}
                    rewritten={unknown && chosen?.goalUnknown ? chosen.goalUnknown : chosen?.goal}
                    from={value.from}
                    to={value.to}
                />
            )}
            <RadioGroup.Root
                aria-label={label}
                className="choices"
                value={value.option === undefined ? '' : String(value.option)}
                disabled={disabled}
                onValueChange={(next) => {
                    const option = Number(next);
                    onChange({ option, number: options[option]?.amount?.suggested });
                }}
            >
                {options.map((option, index) => (
                    <div key={option.label} className="choice" data-chosen={index === value.option || undefined}>
                        <RadioGroup.Item value={String(index)} className="choice-item">
                            <span className="choice-words">
                                <b>{option.label}</b>
                                <span>
                                    {option.routine && <Repeat aria-hidden />}
                                    {option.consequence}
                                </span>
                            </span>
                            <RadioGroup.Indicator className="choice-check">
                                <Check aria-hidden strokeWidth={3} />
                            </RadioGroup.Indicator>
                        </RadioGroup.Item>
                        {index === value.option && option.amount && (
                            <div className="choice-extra">
                                <p>{option.amount.label || option.amount.unit}</p>
                                <AmountField
                                    label={option.amount.label || option.amount.unit}
                                    value={value.number}
                                    min={option.amount.min}
                                    max={option.amount.max}
                                    disabled={disabled}
                                    onChange={(number) => onChange({ ...value, number })}
                                />
                            </div>
                        )}
                        {index === value.option && option.measure && (
                            <Measure label={option.measure} value={value} disabled={disabled} onChange={onChange} />
                        )}
                    </div>
                ))}
            </RadioGroup.Root>
        </>
    );
}
