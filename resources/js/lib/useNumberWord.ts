import { useTranslation } from 'react-i18next';

/** Up to here a number is written as a word. */
const words = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

/** A count of tasks, people, or things, as a sentence says it. */
export function useNumberWord() {
    const { t, i18n } = useTranslation();

    return (count: number) => {
        const word = words.find((value) => value === count);

        return word ? t(`numbers.${word}`) : new Intl.NumberFormat(i18n.language).format(count);
    };
}
