import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { dayText } from '@/lib/day';
import { useNumberWord } from '@/lib/useNumberWord';
import { useStretch } from '@/lib/useStretch';

describe('dayText', () => {
    it('says the year only when it is another', () => {
        expect(dayText('2027-02-26', 'pt-BR', { today: '2027-01-04' })).toBe('26 de fevereiro');
        expect(dayText('2028-02-26', 'pt-BR', { today: '2027-01-04' })).toBe('26 de fevereiro de 2028');
    });
});

describe('useStretch', () => {
    it.each([
        ['one day', '2027-02-25', '2027-02-25', '25 fev'],
        ['two days', '2027-02-01', '2027-02-02', '1 e 2 fev'],
        ['days of one month', '2027-01-11', '2027-01-22', '11 a 22 jan'],
        ['days of two months', '2027-01-28', '2027-02-02', '28 jan a 2 fev'],
        ['two days of two months', '2027-01-31', '2027-02-01', '31 jan e 1 fev'],
    ])('says %s', (_, start, end, words) => {
        const { result } = renderHook(() => useStretch());

        expect(result.current.stretch({ start, end })).toBe(words);
    });
});

describe('useNumberWord', () => {
    it('writes the small ones out', () => {
        const { result } = renderHook(() => useNumberWord());

        expect([result.current(2), result.current(10), result.current(11)]).toEqual(['duas', 'dez', '11']);
    });
});
