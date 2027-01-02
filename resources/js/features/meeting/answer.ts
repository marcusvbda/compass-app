import type { TFunction } from 'i18next';
import type { AnswerValue, TurnKind, Turn } from '@/features/meeting/meeting';
import { dateOf } from '@/lib/day';
import { firstName } from '@/lib/personName';

/** What the control shows before the person touches it: what the maestro suggests. */
export function suggestedAnswer(turn: Turn): AnswerValue {
    switch (turn.kind) {
        case 'number':
            return { number: turn.number?.suggested };
        case 'split':
            return { number: turn.split?.suggested };
        case 'date':
            return { date: turn.calendar?.suggested };
        case 'person':
            return turn.suggested ? { person: turn.suggested } : {};
        default:
            return {};
    }
}

const between = (value: number | undefined, min: number, max: number) =>
    value !== undefined && value >= min && value <= max;

/** Whether the value answers the turn. The server checks it again. */
export function isAnswered(turn: Turn, value: AnswerValue) {
    switch (turn.kind) {
        case 'number':
            return between(value.number, turn.number?.min ?? 0, turn.number?.max ?? 0);
        case 'split':
            return between(value.number, 0, turn.split?.total ?? 0);
        case 'options': {
            const option = turn.options?.[value.option ?? -1];
            if (!option) {
                return false;
            }
            if (option.amount) {
                return between(value.number, option.amount.min, option.amount.max);
            }

            // Both numbers, or neither: who does not know them says so.
            return !option.measure || (value.from === undefined) === (value.to === undefined);
        }
        case 'date':
            return turn.calendar?.days.some((day) => day.date === value.date && day.state !== 'off') ?? false;
        case 'person':
            return turn.people?.some((person) => person.id === value.person) ?? false;
        default:
            return false;
    }
}

/** These send as soon as one is chosen, or belong to another button. */
const withoutSubmit: readonly TurnKind[] = ['yes_no', 'deadline', 'text'];

/** What the button that sends says, or undefined for a turn that has none. */
export function submitLabel(turn: Turn, value: AnswerValue, t: TFunction) {
    if (withoutSubmit.includes(turn.kind)) {
        return undefined;
    }
    if (turn.kind === 'close') {
        return t('meeting.close.submit');
    }
    if (turn.kind === 'options' && turn.options?.[value.option ?? -1]?.routine) {
        return t('meeting.options.routine');
    }
    if (turn.kind === 'date' && value.date) {
        const state = turn.calendar?.days.find((day) => day.date === value.date)?.state;

        return t(state === 'fits' ? 'meeting.date.submit' : 'meeting.date.try', { day: dateOf(value.date).getDate() });
    }
    if (turn.kind === 'person' && value.person) {
        const person = turn.people?.find(({ id }) => id === value.person);

        return turn.submit || t('meeting.person.submit', { name: firstName(person?.name ?? '') });
    }

    return turn.submit || t('conversation.answer');
}
