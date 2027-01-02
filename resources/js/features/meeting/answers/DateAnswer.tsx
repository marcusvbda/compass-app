import { ChevronLeft, ChevronRight } from 'lucide-react';
import { type KeyboardEvent, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import type { CalendarDay, Turn } from '@/features/meeting/meeting';
import { capitalized, type Day, dateOf, dayText } from '@/lib/day';

const weekdays = [0, 1, 2, 3, 4, 5, 6] as const;

/** Monday is the first. */
const weekday = (date: Date) => (date.getDay() + 6) % 7;

function dayOf(date: Date): Day {
    const two = (number: number) => String(number).padStart(2, '0');

    return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

function plus(day: Day, count: number): Day {
    const date = dateOf(day);
    date.setDate(date.getDate() + count);

    return dayOf(date);
}

function plusMonths(month: string, count: number) {
    const date = dateOf(`${month}-01`);
    date.setMonth(date.getMonth() + count);

    return dayOf(date).slice(0, 7);
}

/** Every day of the weeks that the month touches. */
function weeksOf(month: string) {
    const first = `${month}-01`;
    const start = plus(first, -weekday(dateOf(first)));
    const weeks: Day[][] = [];
    for (let day = start; day.slice(0, 7) <= month; day = plus(day, 7)) {
        const monday = day;
        weeks.push(weekdays.map((index) => plus(monday, index)));
    }

    return weeks;
}

/** How far each key goes, in days. */
const steps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

interface DateAnswerProps {
    calendar: NonNullable<Turn['calendar']>;
    value: Day | undefined;
    disabled: boolean;
    onChange: (day: Day) => void;
    onCorrect: () => void;
}

/** The days on which it can end, each marked by what fits until it. */
export function DateAnswer({ calendar, value, disabled, onChange, onCorrect }: DateAnswerProps) {
    const { t, i18n } = useTranslation();
    const title = useId();
    const grid = useRef<HTMLTableElement>(null);
    const { days } = calendar;
    const first = days[0]?.date ?? calendar.suggested;
    const last = days[days.length - 1]?.date ?? calendar.suggested;
    const [active, setActive] = useState(value ?? calendar.suggested);
    const [month, setMonth] = useState(active.slice(0, 7));
    const known = new Map(days.map((day) => [day.date, day]));
    const chosen = value ? known.get(value) : undefined;
    const weeks = weeksOf(month);
    // Exactly one day takes the focus, whatever month is shown.
    const reachable = weeks.flat().filter((day) => known.has(day));
    const focusable = reachable.includes(active) ? active : reachable[0];

    const move = (event: KeyboardEvent) => {
        const step = steps[event.key];
        if (!step || !focusable) {
            return;
        }
        event.preventDefault();
        const next = plus(focusable, step);
        if (next < first || next > last) {
            return;
        }
        // The day may be in a month that is not drawn yet.
        flushSync(() => {
            setActive(next);
            setMonth(next.slice(0, 7));
        });
        grid.current?.querySelector<HTMLElement>(`[data-day="${next}"]`)?.focus();
    };

    const monthName = new Intl.DateTimeFormat(i18n.language, {
        month: 'long',
        ...(month.slice(0, 4) !== first.slice(0, 4) && { year: 'numeric' }),
    }).format(dateOf(`${month}-01`));

    return (
        <div className="calendar">
            <div>
                <div className="calendar-head">
                    <h2 id={title} aria-live="polite">
                        {capitalized(monthName, i18n.language)}
                    </h2>
                    <Button
                        variant="ghost"
                        size="icon"
                        aria-label={t('meeting.date.previous')}
                        disabled={month <= first.slice(0, 7)}
                        onClick={() => setMonth(plusMonths(month, -1))}
                    >
                        <ChevronLeft aria-hidden />
                    </Button>
                    <Button
                        variant="ghost"
                        size="icon"
                        aria-label={t('meeting.date.next')}
                        disabled={month >= last.slice(0, 7)}
                        onClick={() => setMonth(plusMonths(month, 1))}
                    >
                        <ChevronRight aria-hidden />
                    </Button>
                </div>
                <table ref={grid} aria-labelledby={title} role="grid">
                    <thead>
                        <tr>
                            {weekdays.map((index) => (
                                <th key={index} scope="col" abbr={t(`meeting.date.weekday.${index}.long`)}>
                                    {t(`meeting.date.weekday.${index}.short`)}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody onKeyDown={move}>
                        {weeks.map((week) => (
                            <tr key={week[0]}>
                                {week.map((day) => {
                                    const shown = known.get(day);
                                    const number = dateOf(day).getDate();
                                    if (!shown) {
                                        return (
                                            <td key={day} className="calendar-past">
                                                {number}
                                            </td>
                                        );
                                    }

                                    return (
                                        <td key={day} aria-selected={day === value}>
                                            <button
                                                type="button"
                                                data-day={day}
                                                data-state={shown.state}
                                                data-chosen={day === value || undefined}
                                                tabIndex={day === focusable ? 0 : -1}
                                                disabled={disabled}
                                                // A day off keeps the focus that the arrows give it, to be passed over.
                                                aria-disabled={shown.state === 'off' || undefined}
                                                aria-label={t(`meeting.date.day.${shown.state}`, {
                                                    day: dayText(day, i18n.language, { style: 'long' }),
                                                })}
                                                onClick={() => {
                                                    if (shown.state !== 'off') {
                                                        setActive(day);
                                                        onChange(day);
                                                    }
                                                }}
                                            >
                                                {number}
                                                {number === 1 && day.slice(0, 7) !== month && (
                                                    <small>{dayText(day, i18n.language, { style: 'month' })}</small>
                                                )}
                                            </button>
                                        </td>
                                    );
                                })}
                            </tr>
                        ))}
                    </tbody>
                </table>
                <ul aria-hidden className="calendar-legend">
                    {(['no', 'cut', 'fits'] as const).map((state) => (
                        <li key={state} data-state={state}>
                            {t(`meeting.date.legend.${state}`)}
                        </li>
                    ))}
                </ul>
            </div>
            {chosen && <ChosenDay day={chosen} tight={calendar.tight} onCorrect={onCorrect} disabled={disabled} />}
        </div>
    );
}

interface ChosenDayProps {
    day: CalendarDay;
    tight: string;
    disabled: boolean;
    onCorrect: () => void;
}

/** What the chosen day means for the work, all of it counted by the server. */
function ChosenDay({ day, tight, disabled, onCorrect }: ChosenDayProps) {
    const { t, i18n } = useTranslation();
    const { slack } = day;

    return (
        <div className="calendar-day" aria-live="polite">
            <h3>{capitalized(dayText(day.date, i18n.language, { style: 'long' }), i18n.language)}</h3>
            <p>
                <b>{day.workdays}</b>
                <span>{t('meeting.date.workdays', { count: day.workdays })}</span>
            </p>
            {slack !== null && slack >= 0 && (
                <p>
                    <b>{slack}</b>
                    <span>
                        {t('meeting.date.slack', { count: slack })}{' '}
                        {slack === 0 && tight && t('meeting.date.tight', { stage: tight })}
                    </span>
                </p>
            )}
            {slack !== null && slack < 0 && (
                <p>
                    <b>{-slack}</b>
                    <span>{t(`meeting.date.short.${day.state === 'cut' ? 'cut' : 'no'}`, { count: -slack })}</span>
                </p>
            )}
            {slack !== null && (
                <div className="calendar-estimate">
                    {t('meeting.stages.estimated')}{' '}
                    <button type="button" className="talk-link" disabled={disabled} onClick={onCorrect}>
                        {t('meeting.stages.correct')}
                    </button>
                </div>
            )}
        </div>
    );
}
