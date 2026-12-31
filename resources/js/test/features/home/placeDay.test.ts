import { describe, expect, it } from 'vitest';
import type { DayEntry } from '@/features/home/briefing';
import { placeDay } from '@/features/home/placeDay';

const at = (hour: number, minute = 0) => new Date(2027, 0, 5, hour, minute).getTime();
const entry = (hour: number, done = false): DayEntry => ({
    id: String(hour),
    at: new Date(at(hour)).toISOString(),
    by: { kind: 'you' },
    text: 'Task',
    done,
});
const ids = (entries: DayEntry[]) => entries.map((item) => item.id);

describe('placeDay', () => {
    it('puts what happened before the light, and what comes after it', () => {
        const { past, next, light } = placeDay([entry(8, true), entry(11), entry(15)], at(12));

        expect(ids(past)).toEqual(['8', '11']);
        expect(ids(next)).toEqual(['15']);
        expect(light).toBeGreaterThan(past[1].place);
        expect(light).toBeLessThan(next[0].place);
    });

    it('moves the light with the clock, and past an entry when its time comes', () => {
        const day = [entry(8, true), entry(12)];
        const lights = [at(8), at(9), at(10), at(11, 59), at(12), at(18), at(23, 59)].map((now) => placeDay(day, now));

        lights.slice(1).forEach(({ light }, index) => expect(light).toBeGreaterThan(lights[index].light));
        expect(ids(lights[3].next)).toEqual(['12']);
        expect(ids(lights[4].next)).toEqual([]);
        expect(lights[6].light).toBeLessThan(100);
    });

    it('keeps what is done behind the light, even ahead of its time', () => {
        const { past, progress } = placeDay([entry(9, true), entry(12)], at(7));

        expect(ids(past)).toEqual(['9']);
        expect(progress).toBe(0);
    });

    it('has only the light on an empty day', () => {
        const { past, next, light } = placeDay([], at(12));

        expect([past, next]).toEqual([[], []]);
        expect(light).toBeGreaterThan(40);
        expect(light).toBeLessThan(60);
    });
});
