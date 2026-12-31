import { Check } from 'lucide-react';
import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import type { DayEntry } from '@/features/home/briefing';
import { placeDay } from '@/features/home/placeDay';

interface DayLineProps {
    day: DayEntry[];
    now: number;
    maestroName: string;
}

const at = (place: number) => ({ '--at': `${place}%` }) as CSSProperties;

/** The person's day in order: what happened, the time now, lit, and what comes. On a phone it stands up. */
export function DayLine({ day, now, maestroName }: DayLineProps) {
    const { t, i18n } = useTranslation();
    const { past, next, light, step, progress } = placeDay(day, now);
    const clock = new Intl.DateTimeFormat(i18n.language, { hour: '2-digit', minute: '2-digit' });

    const entry = (item: (typeof past)[number], when: 'past' | 'next') => {
        const who = { maestro: maestroName, you: t('home.day.you'), person: 'name' in item.by ? item.by.name : '' };

        return (
            <li
                key={item.id}
                style={at(item.place)}
                data-when={when}
                data-done={item.done || undefined}
                data-you={item.by.kind === 'you' || undefined}
            >
                <span aria-hidden className="home-day-dot">
                    {item.done && <Check strokeWidth={3} />}
                </span>
                <time dateTime={item.at}>{clock.format(new Date(item.at))}</time> <b>{who[item.by.kind]}</b>
                <p>{item.text}</p>
                {item.done && <span className="sr-only">{t('home.day.done')}</span>}
            </li>
        );
    };

    return (
        <section
            aria-label={t('home.day.label')}
            className="home-day"
            style={{ '--light': light / 100, '--step': `${step}%`, '--progress': progress } as CSSProperties}
        >
            <ol>
                {past.map((item) => entry(item, 'past'))}
                <li className="home-day-now" aria-current="time" style={at(light)}>
                    <span className="sr-only">{t('home.day.now')}</span>{' '}
                    <time dateTime={new Date(now).toISOString()}>{clock.format(now)}</time>
                </li>
                {next.map((item) => entry(item, 'next'))}
            </ol>
        </section>
    );
}
