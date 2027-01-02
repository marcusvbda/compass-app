import type { Day } from '@/lib/day';

/** From which share of the limit the server calls it near. The meter marks it. */
export const nearPercent = 80;

/** What the workspace used this month. It never has an amount of money: what the AI costs is internal. */
export interface Usage {
    state: 'within' | 'near' | 'reached' | 'uncapped';
    start: Day;
    renews: Day;
    /** Of the month's limit. 0 when there is none. */
    percent: number;
}
