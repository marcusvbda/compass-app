import type { CSSProperties } from 'react';
import type { ProjectRow } from '@/features/projects/list/projects';
import { heightAt, positionOf } from '@/features/projects/list/timeScale';
import type { Day } from '@/lib/day';

/** The color of every way, from today to its light. It is drawn once for the whole list. */
const ink = 'project-path-ink';

export function PathInk() {
    return (
        <svg aria-hidden className="path-ink">
            <linearGradient id={ink}>
                <stop offset="0" />
                <stop offset="0.45" />
                <stop offset="1" />
            </linearGradient>
        </svg>
    );
}

/** A milestone is beyond the scale when the delivery is too. */
const ahead = (row: ProjectRow, today: Day) =>
    row.milestones.map(({ name, day }) => ({ name, ...positionOf(day, today) })).filter(({ when }) => when === 'ahead');

/** The milestones of a project that are on the scale, and how far along its way each one is. */
export function marksOf(row: ProjectRow, today: Day) {
    const end = row.endsOn ? positionOf(row.endsOn, today).at : 0;

    return ahead(row, today).map(({ name, at }) => ({ name, at, up: end > 0 ? heightAt(at / end) : 0 }));
}

/**
 * The way of a project from today, through its milestones, to the light of its
 * delivery. It is only a drawing: the row says everything in words.
 */
export function ProjectPath({ row, today }: { row: ProjectRow; today: Day }) {
    return (
        <div aria-hidden className="path">
            <i className="path-start" />
            <div className="path-line">
                {row.section !== 'past' && (
                    <svg viewBox="0 0 3 1" preserveAspectRatio="none">
                        {/* Its points are evenly apart, so what it climbs is `heightAt`. */}
                        <path d="M0 1C1 1 2 0 3 0" stroke={row.meeting ? undefined : `url(#${ink})`} />
                    </svg>
                )}
                {marksOf(row, today).map(({ name, at, up }) => (
                    <i
                        key={`${name} ${at}`}
                        className="path-mark"
                        style={{ '--at': at, '--up': up } as CSSProperties}
                    />
                ))}
                {row.endsOn && <i className="path-light" />}
            </div>
        </div>
    );
}
