import { type CSSProperties, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { FeaturedProject, ProjectItem } from '@/features/projects/list/ProjectItem';
import { PathInk } from '@/features/projects/list/ProjectPath';
import { type Counts, featuredOf, groupsOf, type ProjectPage } from '@/features/projects/list/projects';
import { monthsOf } from '@/features/projects/list/timeScale';
import { useNearEnd } from '@/features/projects/list/useNearEnd';
import { type Day, dayText } from '@/lib/day';

function Ruler({ today }: { today: Day }) {
    const { t, i18n } = useTranslation();

    return (
        <div aria-hidden className="ruler">
            <p>
                <b>{t('projects.ruler.today')}</b>
                {monthsOf(today).map(({ day, at }) => (
                    <span key={day} style={{ '--at': at } as CSSProperties}>
                        {dayText(day, i18n.language, { style: 'month' }).replace('.', '')}
                    </span>
                ))}
            </p>
        </div>
    );
}

interface ProjectRowsProps {
    projects: ProjectPage;
    counts: Counts;
    today: Day;
    phone: boolean;
    /** See `ProjectNow`. */
    alone: boolean;
    /** On a phone, what was searched for is one plain list. */
    plain: boolean;
    more: 'idle' | 'loading' | 'failed';
    onMore: VoidFunction;
    /** The screen has just opened, and each way draws itself. */
    arriving: boolean;
    onArrived: VoidFunction;
    /** Shows every project that needs the person. Without it, they are all there. */
    onAllYours?: VoidFunction;
}

/** The rows, in their groups, under a scale of time that is the same for all. */
export function ProjectRows({
    projects,
    counts,
    today,
    phone,
    alone,
    plain,
    more,
    onMore,
    arriving,
    onArrived,
    onAllYours,
}: ProjectRowsProps) {
    const { t } = useTranslation();
    const end = useRef<HTMLDivElement>(null);
    const waiting = projects.next_cursor !== null;
    useNearEnd(end, waiting && more === 'idle', onMore);
    const featured = plain ? null : featuredOf(projects.data);
    const groups = groupsOf(projects.data);

    return (
        <div
            className="project-rows"
            data-arriving={arriving || undefined}
            data-plain={plain || undefined}
            onAnimationEnd={onArrived}
        >
            <PathInk />
            {!phone && <Ruler today={today} />}
            <div className="project-groups">
                {groups.map((group) => (
                    <section key={group.name} aria-labelledby={`projects-${group.name}`}>
                        <h2 id={`projects-${group.name}`}>{t(`projects.group.${group.name}`)}</h2>
                        {group.name === 'yours' && onAllYours && counts.yours > group.rows.length && (
                            <Button variant="ghost" className="project-group-all" onClick={onAllYours}>
                                {t('projects.group.all', { count: counts.yours })}
                            </Button>
                        )}
                        <ul>
                            {group.rows.map((row) =>
                                row.key === featured ? (
                                    <FeaturedProject
                                        key={row.key}
                                        row={row}
                                        today={today}
                                        alone={alone}
                                        phone={phone}
                                    />
                                ) : (
                                    <ProjectItem key={row.key} row={row} today={today} alone={alone} />
                                ),
                            )}
                        </ul>
                    </section>
                ))}
            </div>
            <div ref={end} className="project-more">
                {waiting && more !== 'failed' && (
                    <>
                        <p role="status" className="sr-only">
                            {more === 'loading' && t('projects.more.loading')}
                        </p>
                        <div aria-hidden className="project-skeletons">
                            {[1, 2, 3].map((row) => (
                                <p key={row}>
                                    <i />
                                    <i />
                                    <i />
                                </p>
                            ))}
                        </div>
                    </>
                )}
                {more === 'failed' && (
                    <p role="alert" className="project-failure">
                        {t('projects.more.failed')}
                        <Button variant="secondary" onClick={onMore}>
                            {t('projects.more.retry')}
                        </Button>
                    </p>
                )}
            </div>
        </div>
    );
}
