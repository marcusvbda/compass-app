import { Minus, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface AmountFieldProps {
    /** What is being counted. It names the input and its two buttons. */
    label: string;
    /** Undefined while the person has nothing typed. */
    value: number | undefined;
    min: number;
    max: number;
    /** After the number, such as what it counts. */
    unit?: string;
    size?: 'sm' | 'md' | 'lg';
    disabled?: boolean;
    onChange: (value: number | undefined) => void;
}

/** A whole number, typed or stepped one by one. */
export function AmountField({ label, value, min, max, unit, size = 'sm', disabled, onChange }: AmountFieldProps) {
    const { t } = useTranslation();
    const within = (next: number) => Math.min(max, Math.max(min, next));
    const text = value === undefined ? '' : String(value);

    return (
        <div className="amount" data-size={size}>
            <button
                type="button"
                className="amount-step"
                aria-label={t('amount.less', { label })}
                disabled={disabled || (value !== undefined && value <= min)}
                onClick={() => onChange(within((value ?? min + 1) - 1))}
            >
                <Minus aria-hidden />
            </button>
            <label className="amount-box">
                <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    aria-label={unit ? `${label} (${unit})` : label}
                    value={text}
                    maxLength={String(max).length}
                    disabled={disabled}
                    style={{ width: `${Math.max(1, text.length)}ch` }}
                    onChange={(event) => {
                        const digits = event.target.value.replace(/\D/g, '');
                        onChange(digits ? Number(digits) : undefined);
                    }}
                    onBlur={() => value !== undefined && within(value) !== value && onChange(within(value))}
                />
                {unit && <span aria-hidden>{unit}</span>}
            </label>
            <button
                type="button"
                className="amount-step"
                aria-label={t('amount.more', { label })}
                disabled={disabled || (value !== undefined && value >= max)}
                onClick={() => onChange(within((value ?? min - 1) + 1))}
            >
                <Plus aria-hidden />
            </button>
        </div>
    );
}
