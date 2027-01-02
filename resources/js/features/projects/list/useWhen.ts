import { useTranslation } from 'react-i18next';
import { daysBetween } from '@/features/projects/list/timeScale';
import { type Day, dateOf, dayText } from '@/lib/day';

/** Nearer than this, a day has only one year it can be of. */
const sameYear = 180;

/** How the list calls a day, for who reads it today. */
export function useWhen(today: Day) {
    const { t, i18n } = useTranslation();

    /** "12 de fevereiro", with the year of one that is far. */
    const dated = (day: Day) =>
        dayText(day, i18n.language, Math.abs(daysBetween(today, day)) < sameYear ? undefined : { today });

    return {
        dated,
        /** As short as it can be said: "hoje", "sexta", "dia 13", "12 de fevereiro". */
        when: (day: Day) => {
            const away = daysBetween(today, day);
            if (away === 0) {
                return t('projects.day.today');
            }
            if (away > 0 && away < 7) {
                const weekday = new Intl.DateTimeFormat(i18n.language, { weekday: 'long' }).format(dateOf(day));

                // "sexta-feira" is only said in full in writing.
                return weekday.split('-')[0];
            }
            if (away > 0 && day.slice(0, 7) === today.slice(0, 7)) {
                return t('projects.day.number', { day: dateOf(day).getDate() });
            }

            return dated(day);
        },
    };
}
