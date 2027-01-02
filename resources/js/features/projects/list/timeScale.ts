import { type Day, dateOf } from '@/lib/day';

/** How far ahead the scale goes. It is the same for every project, whatever is on the screen. */
const monthsAhead = 4;
/** Below 1, the days near today take more room than the far ones. */
const lean = 0.7;
const dayLength = 86_400_000;

export const daysBetween = (from: Day, to: Day) => Math.round((Date.parse(to) - Date.parse(from)) / dayLength);

const written = (year: number, month: number, day: number): Day =>
    new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10);

/** The same day some months later, or the last one of a shorter month. */
function monthsAfter(day: Day, months: number) {
    const date = dateOf(day);
    const [year, month] = [date.getFullYear(), date.getMonth() + months];
    const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();

    return written(year, month, Math.min(date.getDate(), last));
}

interface Position {
    /** From 0, today, to 1, four months from now. */
    at: number;
    when: 'past' | 'ahead' | 'beyond';
}

/** Where a day is, for who reads the list today. */
export function positionOf(day: Day, today: Day): Position {
    const away = daysBetween(today, day);
    const length = daysBetween(today, monthsAfter(today, monthsAhead));
    if (away < 0) {
        return { at: 0, when: 'past' };
    }

    return away > length ? { at: 1, when: 'beyond' } : { at: (away / length) ** lean, when: 'ahead' };
}

/** The first day of each month that has room for its name, and where it is. */
export function monthsOf(today: Day) {
    const date = dateOf(today);

    return (
        Array.from({ length: monthsAhead }, (_, index) => written(date.getFullYear(), date.getMonth() + index + 1, 1))
            .map((day) => ({ day, ...positionOf(day, today) }))
            // Nearer than this, it would be over the word for today, or past the last light.
            .filter(({ at, when }) => when === 'ahead' && at >= 0.1 && at <= 0.95)
    );
}

/** How high the way is, from 0 to 1, after a part of it: flat where it leaves and where it arrives. */
export const heightAt = (part: number) => part * part * (3 - 2 * part);
