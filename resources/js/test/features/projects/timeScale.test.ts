import { describe, expect, it } from 'vitest';
import { daysBetween, heightAt, monthsOf, positionOf } from '@/features/projects/list/timeScale';

const today = '2027-01-04';
const at = (day: string, from = today) => positionOf(day, from);

describe('positionOf', () => {
    it('starts today and ends four months from now', () => {
        expect(at(today)).toEqual({ at: 0, when: 'ahead' });
        expect(at('2027-05-04')).toEqual({ at: 1, when: 'ahead' });
    });

    it('goes no further on either side', () => {
        expect(at('2027-05-05')).toEqual({ at: 1, when: 'beyond' });
        expect(at('2029-01-01')).toEqual({ at: 1, when: 'beyond' });
        expect(at('2027-01-03')).toEqual({ at: 0, when: 'past' });
        expect(at('2025-01-01')).toEqual({ at: 0, when: 'past' });
    });

    it('gives more room to what is near', () => {
        const positions = ['2027-01-11', '2027-01-18', '2027-01-25', '2027-02-01'].map((day) => at(day).at);
        const steps = positions.map((position, index) => position - (positions[index - 1] ?? 0));

        expect(steps).toEqual([...steps].sort((one, other) => other - one));
        // Half of the time takes more than half of the line.
        expect(at('2027-03-05').at).toBeCloseTo(0.615, 2);
    });

    it('ends in the last day of a month that is shorter', () => {
        expect(at('2027-02-28', '2026-10-31')).toEqual({ at: 1, when: 'ahead' });
        expect(at('2027-03-01', '2026-10-31').when).toBe('beyond');
        expect(at('2028-02-29', '2027-10-31')).toEqual({ at: 1, when: 'ahead' });
    });
});

describe('monthsOf', () => {
    it('names the months that start on the line', () => {
        expect(monthsOf(today).map(({ day }) => day)).toEqual(['2027-02-01', '2027-03-01', '2027-04-01']);
        expect(monthsOf('2027-10-15').map(({ day }) => day)).toEqual([
            '2027-11-01',
            '2027-12-01',
            '2028-01-01',
            '2028-02-01',
        ]);
    });

    it('leaves out one that would be over the word for today', () => {
        expect(monthsOf('2027-01-30').map(({ day }) => day)).toEqual(['2027-03-01', '2027-04-01', '2027-05-01']);
    });
});

it('counts days across a change of year and of clock', () => {
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1);
    expect(daysBetween('2027-03-01', '2027-11-30')).toBe(274);
    expect(daysBetween('2027-01-04', '2027-01-01')).toBe(-3);
});

it('climbs from one end to the other, flat at both', () => {
    expect([0, 0.5, 1].map(heightAt)).toEqual([0, 0.5, 1]);
    expect(heightAt(0.1)).toBeLessThan(0.05);
});
