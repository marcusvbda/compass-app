import { Pencil } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import type { SummaryLine } from '@/features/meeting/meeting';
import { capitalized, type Day, dayText } from '@/lib/day';

interface ClosingAnswerProps {
    lines: SummaryLine[];
    today: Day;
    disabled: boolean;
    /** Changes the answer that a line comes from. */
    onChange: (turnId: number) => void;
}

/** All that was agreed, in a few lines. */
export function ClosingAnswer({ lines, today, disabled, onChange }: ClosingAnswerProps) {
    const { t, i18n } = useTranslation();

    return (
        <ul className="summary">
            {lines.map((line, index) => (
                <li key={index}>
                    <span>{line.label}</span>
                    <b>
                        {line.date
                            ? capitalized(dayText(line.date, i18n.language, { style: 'long', today }), i18n.language)
                            : line.text}
                    </b>
                    <Button
                        variant="ghost"
                        size="icon"
                        aria-label={t('meeting.change', { topic: line.label })}
                        disabled={disabled}
                        onClick={() => onChange(line.turnId)}
                    >
                        <Pencil aria-hidden />
                    </Button>
                </li>
            ))}
        </ul>
    );
}
