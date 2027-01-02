import type { Day } from '@/lib/day';

/** From which share of the cap the server calls it near. The meter marks it. */
export const nearPercent = 80;

/** What the workspace used this month, as the server counts it. Amounts are in millionths of a dollar. */
export interface Usage {
    state: 'within' | 'near' | 'reached' | 'uncapped';
    start: Day;
    renews: Day;
    spent: number;
    /** 0 when there is none. */
    cap: number;
    left: number;
    percent: number;
    /** Calls that used something at a cost nobody knows. */
    unpriced: number;
}

const micros = 1_000_000;
const cent = micros / 100;

/**
 * The amounts as they are read. What was used is rounded down and what is left
 * up, so that the two still add up to the cap.
 */
export function amounts({ spent, cap, left }: Usage, language: string) {
    const money = new Intl.NumberFormat(language, { style: 'currency', currency: 'USD' });
    const text = (value: number) => money.format(value / micros);

    return {
        spent: text(Math.floor(spent / cent) * cent),
        cap: text(cap),
        left: text(Math.ceil(left / cent) * cent),
    };
}
