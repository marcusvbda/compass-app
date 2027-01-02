import { useTranslation } from 'react-i18next';
import { type Day, type Stretch, stretchParts } from '@/lib/day';

/** Days as a card or a label says them: "4 a 8 jan", "1 e 2 fev", "25 fev". */
export function useStretch() {
    const { t, i18n } = useTranslation();
    const say = ({ number, month }: { number: string; month: string }) => t('days.day', { number, month });

    return {
        stretch: (days: Stretch) => {
            const { kind, from, to, sameMonth } = stretchParts(days, i18n.language);
            if (kind === 'one') {
                return say(to);
            }

            return t(`days.${kind}`, { from: sameMonth ? from.number : say(from), to: say(to) });
        },
        day: (day: Day) => say(stretchParts({ start: day, end: day }, i18n.language).to),
    };
}
