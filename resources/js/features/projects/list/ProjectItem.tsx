import { Link } from '@inertiajs/react';
import { type CSSProperties, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { marksOf, ProjectPath } from '@/features/projects/list/ProjectPath';
import { ProjectNow } from '@/features/projects/list/ProjectNow';
import { placeNames } from '@/features/projects/list/placeNames';
import type { ProjectRow } from '@/features/projects/list/projects';
import { daysBetween, positionOf } from '@/features/projects/list/timeScale';
import { useWhen } from '@/features/projects/list/useWhen';
import type { Day } from '@/lib/day';
import { useStretch } from '@/lib/useStretch';
import { useWidth } from '@/lib/useWidth';

interface ItemProps {
    row: ProjectRow;
    today: Day;
    /** The list is of someone who sees only the projects they work in. */
    alone: boolean;
}

/** The name, which is the link of the whole row. */
function Name({ row }: { row: ProjectRow }) {
    return (
        <Link
            href={row.meeting ? `/meetings/${row.id}` : `/projects/${row.id}`}
            className="project-name"
            title={row.name}
        >
            {row.name}
        </Link>
    );
}

/** A project in one line, or a meeting that was left open. */
export function ProjectItem({ row, today, alone }: ItemProps) {
    const { t } = useTranslation();
    const { dated } = useWhen(today);
    const { day } = useStretch();
    const end = row.endsOn ? positionOf(row.endsOn, today) : null;
    const delivery = row.endsOn && dated(row.endsOn);
    const past = end?.when === 'past';

    return (
        <li
            className="project"
            data-when={end?.when ?? 'open'}
            style={{ '--at': end?.at, '--said': `${(delivery?.length ?? 0) * 0.5}rem` } as CSSProperties}
        >
            <Name row={row} />
            {row.now && <ProjectNow now={row.now} today={today} alone={alone} />}
            {row.meeting && (
                <p className="project-now">
                    <span className="project-task">
                        {row.meeting.question
                            ? t('projects.meeting.question', { question: row.meeting.question })
                            : t(`projects.meeting.${row.meeting.status}`)}
                    </span>
                    <b aria-hidden>{t('projects.meeting.resume')}</b>
                </p>
            )}
            <ProjectPath row={row} today={today} />
            {delivery && row.endsOn ? (
                <p className="project-end">
                    <span className="sr-only">
                        {t(past ? 'projects.end.wasSaid' : 'projects.end.said', { day: delivery })}
                    </span>
                    <span aria-hidden>
                        {past
                            ? t('projects.end.was', { day: delivery })
                            : end?.when === 'beyond'
                              ? delivery
                              : day(row.endsOn)}
                    </span>
                </p>
            ) : (
                <p className="project-end">{t('projects.end.none')}</p>
            )}
        </li>
    );
}

/** What the day of the delivery takes beside its light, in pixels. */
const endWidth = 150;

/** The one project that stands out. */
export function FeaturedProject({ row, today, alone, phone }: ItemProps & { phone: boolean }) {
    const { t } = useTranslation();
    const { dated } = useWhen(today);
    const names = useRef<HTMLDivElement>(null);
    const width = useWidth(names, 600);
    const { at, when } = positionOf(row.endsOn ?? today, today);
    const away = daysBetween(today, row.endsOn ?? today);
    // Without room at its right, the day goes below the light.
    const under = when === 'beyond' || at * width + endWidth > width + (phone ? 0 : 50);
    const marks = marksOf(row, today).map(({ name, at: x }) => ({ name, x: x * width }));
    const bounds = { below: under ? width - endWidth : width, above: under ? width : at * width + 16 };

    return (
        <li
            className="project"
            data-featured
            data-when={when}
            data-under={under || undefined}
            style={{ '--at': at } as CSSProperties}
        >
            <Name row={row} />
            {row.now && (
                <ProjectNow
                    now={row.now}
                    today={today}
                    alone={alone}
                    yourTurn={row.section === 'yours' && row.now.person?.you && !row.now.found}
                />
            )}
            <span aria-hidden className="ui-button project-open">
                {t('projects.openProject')}
            </span>
            <ProjectPath row={row} today={today} />
            <div ref={names} aria-hidden className="project-marks">
                {!phone &&
                    marks.length > 0 &&
                    placeNames(marks, bounds).map((mark) => (
                        <span
                            key={`${mark.name} ${mark.left}`}
                            data-side={mark.side}
                            style={{ left: mark.left, width: mark.width }}
                        >
                            {mark.name}
                        </span>
                    ))}
            </div>
            <p className="project-end">
                <span className="sr-only">{t('projects.end.label')}</span>
                <b>{dated(row.endsOn ?? today)}</b>
                <span>{away === 0 ? t('projects.end.today') : t('projects.end.left', { count: away })}</span>
            </p>
        </li>
    );
}
