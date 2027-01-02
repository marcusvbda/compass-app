import { useTranslation } from 'react-i18next';
import type { ProjectBoard } from '@/features/projects/board/board';
import { dateOf, dayText } from '@/lib/day';
import { firstName } from '@/lib/personName';

/** What the maestro says as the project opens for the first time: which task comes first, whose, and for when. */
export function useFirstWords(board: ProjectBoard) {
    const { t, i18n } = useTranslation();
    const task = board.tasks.find(({ id }) => id === board.next);
    if (!task) {
        return undefined;
    }
    const person = board.people.find(({ id }) => id === task.personId);
    const away = Math.round((dateOf(task.endsOn).getTime() - dateOf(board.today).getTime()) / 86_400_000);
    const weekday = new Intl.DateTimeFormat(i18n.language, { weekday: 'long' }).format(dateOf(task.endsOn));
    const day = away === 0 ? t('board.first.today') : away < 7 ? weekday : dayText(task.endsOn, i18n.language);

    if (!person) {
        return t('board.first.nobody', { day });
    }

    return person.you ? t('board.first.you', { day }) : t('board.first.other', { name: firstName(person.name), day });
}
