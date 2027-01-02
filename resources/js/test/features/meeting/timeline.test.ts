import { describe, expect, it } from 'vitest';
import type { Proposal } from '@/features/meeting/proposal/proposal';
import { drawTimeline, type Drawn } from '@/features/meeting/proposal/timeline';
import { changedProposal, person, proposal, task } from '../../support/proposal';

const say = () => '4 a 8 jan';
const draw = (plan: Proposal, width = 1000) => drawTimeline(plan, width, say);
const item = (drawing: ReturnType<typeof draw>, key: string) =>
    drawing.rows.flatMap((row) => row.items).find((other) => other.key === key) as Drawn;

describe('drawTimeline', () => {
    it('gives each person a row, and each task its days', () => {
        const drawing = draw(proposal());
        const [ana, caio] = drawing.rows;

        expect(ana.items.map(({ key }) => key)).toEqual(['list', 'texts', 'air']);
        expect(caio.items.map(({ key }) => key)).toEqual(['photos']);
        expect(caio.top).toBeGreaterThanOrEqual(ana.top + ana.height);
        // Three weeks of five days, and the weekends take no room.
        const week = drawing.deadline / 3;
        expect(item(drawing, 'list').x).toBe(0);
        expect(item(drawing, 'photos').x).toBeCloseTo(week);
        expect(item(drawing, 'air').x).toBeCloseTo(2 * week);
        expect(item(drawing, 'texts').width).toBeLessThan(item(drawing, 'photos').width);
    });

    it('never draws a task past the deadline, and arrives where the last one that cannot slip is', () => {
        const drawing = draw(proposal());
        const last = item(drawing, 'air');

        expect(last.x + last.width).toBeLessThanOrEqual(drawing.deadline);
        expect(drawing.arrival).toBe(last.y);
        // One link after each of the three, the last of them to the deadline.
        expect(drawing.path).toHaveLength(3);
        expect(drawing.path[2]).toMatch(new RegExp(`L ${drawing.deadline} ${last.y}$`));
    });

    it('puts what one person does at the same time in two lines', () => {
        const plan = proposal();
        plan.tasks.push(task('more', 'Outra coisa', { start: '2027-01-04', end: '2027-01-06' }));
        const drawing = draw(plan);

        expect(item(drawing, 'more').y).not.toBe(item(drawing, 'list').y);
    });

    it('keeps the words of two short tasks apart', () => {
        const days = ['2027-01-04', '2027-01-05', '2027-01-06'];
        const drawing = draw(
            proposal({
                tasks: days.map((day, i) => task(`t${i}`, 'Um nome comprido de tarefa', { start: day, end: day })),
                path: [],
            }),
        );
        const places = days.map((_, i) => item(drawing, `t${i}`).words.y);

        expect(new Set(places).size).toBe(3);
        expect(item(drawing, 't2').leader).toBeGreaterThan(0);
    });

    it('turns the words of the last task back when they would pass the deadline', () => {
        const drawing = draw(
            proposal({
                tasks: [task('end', 'Liberar para todo mundo', { start: '2027-01-22', end: '2027-01-22' })],
            }),
        );

        expect(item(drawing, 'end').words.from).toBe('end');
    });

    it('scrolls instead of making a day too narrow to tell', () => {
        const long = proposal({ deadline: '2027-12-17' });

        expect(draw(long, 600).width).toBeGreaterThan(600);
        expect(draw(proposal(), 600).width).toBeLessThanOrEqual(601);
    });

    it('marks the weeks, with the month said once, and leaves the label of the deadline alone', () => {
        const { ticks } = draw(proposal({ deadline: '2027-02-08' }));

        expect(ticks.filter((tick) => tick.shown && tick.month).map((tick) => tick.day)).toEqual([
            '2027-01-04',
            '2027-02-01',
        ]);
        expect(ticks.at(-1)).toMatchObject({ day: '2027-02-08', shown: false });
    });

    it('draws the holidays, who is away, and where a task was', () => {
        const drawing = draw(
            changedProposal({ closed: [{ name: 'Feriado', start: '2027-01-18', end: '2027-01-19' }] }),
        );
        const away = item(drawing, 'away-2027-01-11');
        const texts = item(drawing, 'texts');

        expect(drawing.closed).toEqual([
            { name: 'Feriado', x: item(drawing, 'air').x, width: expect.closeTo((drawing.deadline / 15) * 2) },
        ]);
        expect(away.kind).toBe('absence');
        expect(texts.before?.x).toBe(away.x);
        expect(texts.x).toBeGreaterThan(away.x + away.width);
    });

    it('starts on the Monday of a plan that starts in the middle of a week', () => {
        const drawing = draw(
            proposal({
                start: '2027-01-06',
                people: [person(1, 'Ana')],
                tasks: [task('list', 'Lista', { start: '2027-01-06' })],
            }),
        );

        expect(drawing.ticks[0].day).toBe('2027-01-04');
        expect(item(drawing, 'list').x).toBeCloseTo((drawing.deadline / 15) * 2);
    });
});
