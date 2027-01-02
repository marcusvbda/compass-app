/** A day as the server writes it: `2027-02-26`. It has no time, and so no time zone. */
export type Day = string;

/** At noon, which is the same day on any clock. */
export function dateOf(day: Day) {
    return new Date(`${day}T12:00:00`);
}

const styles = {
    /** "26 de fevereiro" */
    short: { day: 'numeric', month: 'long' },
    /** "sexta-feira, 26 de fevereiro" */
    long: { weekday: 'long', day: 'numeric', month: 'long' },
    /** "fev." */
    month: { month: 'short' },
} as const satisfies Record<string, Intl.DateTimeFormatOptions>;

/** The day in words, with the year when it is not the one of `today`. */
export function dayText(
    day: Day,
    language: string,
    { style = 'short', today }: { style?: keyof typeof styles; today?: Day } = {},
) {
    const year = today && !day.startsWith(today.slice(0, 4)) ? { year: 'numeric' as const } : {};

    return new Intl.DateTimeFormat(language, { ...styles[style], ...year }).format(dateOf(day));
}

export function capitalized(text: string, language: string) {
    return text.charAt(0).toLocaleUpperCase(language) + text.slice(1);
}
