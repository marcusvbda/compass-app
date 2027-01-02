import { Check } from 'lucide-react';
import { RadioGroup } from 'radix-ui';
import { useTranslation } from 'react-i18next';
import { Avatar } from '@/components/ui/Avatar';
import type { MeetingPerson } from '@/features/meeting/meeting';
import { useStretch } from '@/lib/useStretch';

interface PersonAnswerProps {
    label: string;
    people: MeetingPerson[];
    value: number | undefined;
    disabled: boolean;
    onChange: (person: number) => void;
}

/** Who can do it, with what is known of each and nothing supposed. */
export function PersonAnswer({ label, people, value, disabled, onChange }: PersonAnswerProps) {
    const { t } = useTranslation();
    const { day } = useStretch();

    return (
        <RadioGroup.Root
            aria-label={label}
            className="choices"
            value={value ? String(value) : ''}
            disabled={disabled}
            onValueChange={(next) => onChange(Number(next))}
        >
            {people.map((person) => (
                <div key={person.id} className="choice" data-chosen={person.id === value || undefined}>
                    <RadioGroup.Item value={String(person.id)} className="choice-item choice-person">
                        <Avatar
                            name={person.name}
                            seed={String(person.id)}
                            color={person.avatarColor}
                            photo={person.avatarUrl}
                            className="size-11"
                        />
                        <span className="choice-words">
                            <b>
                                {person.name}
                                {person.you && <small>{t('meeting.person.you')}</small>}
                                <small>{person.position}</small>
                            </b>
                            {person.responsibilities && <span>{person.responsibilities}</span>}
                        </span>
                        <span className="choice-load">
                            {t('meeting.person.openTasks', { count: person.openTasks })}
                            {person.nextDue && (
                                <small>{t('meeting.person.nextDue', { day: day(person.nextDue) })}</small>
                            )}
                        </span>
                        <span aria-hidden className="choice-check" data-empty={person.id !== value || undefined}>
                            {person.id === value && <Check strokeWidth={3} />}
                        </span>
                    </RadioGroup.Item>
                </div>
            ))}
        </RadioGroup.Root>
    );
}
