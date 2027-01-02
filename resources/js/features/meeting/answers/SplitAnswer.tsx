import { useTranslation } from 'react-i18next';
import { AmountField } from '@/components/ui/AmountField';
import { Button } from '@/components/ui/Button';
import { Slider } from '@/components/ui/Slider';
import type { Halves } from '@/features/meeting/meeting';

interface SplitAnswerProps {
    split: Halves;
    /** The left half. */
    value: number | undefined;
    disabled: boolean;
    onChange: (left: number | undefined) => void;
    /** Receives an answer for who sees that it is not a matter of sharing. */
    onAlternative: (text: string) => void;
}

/** One amount shared between two parts: what goes to one leaves the other. */
export function SplitAnswer({ split, value, disabled, onChange, onAlternative }: SplitAnswerProps) {
    const { t } = useTranslation();
    const { total, unit } = split;
    const halves = [
        { side: 'left', name: split.left, amount: value, set: onChange },
        {
            side: 'right',
            name: split.right,
            amount: value === undefined ? undefined : total - value,
            set: (right: number | undefined) =>
                onChange(right === undefined ? undefined : Math.max(0, Math.min(total, total - right))),
        },
    ] as const;

    return (
        <div className="split">
            <Slider
                halves
                label={t('meeting.split.slider', { left: split.left, right: split.right })}
                value={value ?? 0}
                max={total}
                disabled={disabled}
                onChange={onChange}
            />
            <div className="split-halves">
                {halves.map((half) => (
                    <div key={half.side} className="split-half" data-side={half.side}>
                        <p>{half.name}</p>
                        <AmountField
                            size="md"
                            label={`${half.name}, ${unit}`}
                            value={half.amount}
                            min={0}
                            max={total}
                            disabled={disabled}
                            onChange={half.set}
                        />
                    </div>
                ))}
            </div>
            {split.alternatives.length > 0 && (
                <div className="split-alternatives">
                    {split.alternatives.map((text) => (
                        <Button key={text} variant="secondary" disabled={disabled} onClick={() => onAlternative(text)}>
                            {text}
                        </Button>
                    ))}
                </div>
            )}
        </div>
    );
}
