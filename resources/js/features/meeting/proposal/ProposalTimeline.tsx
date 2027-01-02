import { type CSSProperties, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Avatar } from '@/components/ui/Avatar';
import { isChange, type Proposal, type ProposalPerson } from '@/features/meeting/proposal/proposal';
import { type Drawn, drawTimeline } from '@/features/meeting/proposal/timeline';
import { dateOf } from '@/lib/day';
import { firstName } from '@/lib/personName';
import { useStretch } from '@/lib/useStretch';
import { useWidth } from '@/lib/useWidth';

/** What the names take at the left: the same as `--names` in proposal.css. */
const names = 190;

const at = (place: { x?: number; y?: number; width?: number; height?: number }) =>
    ({
        left: place.x,
        top: place.y,
        width: place.width,
        height: place.height,
    }) satisfies CSSProperties;

function Person({ person }: { person: ProposalPerson }) {
    const { t } = useTranslation();

    if (person.id === 0) {
        return (
            <p>
                <b>{t('proposal.nobody')}</b>
            </p>
        );
    }

    return (
        <>
            <Avatar
                name={person.name}
                seed={String(person.id)}
                color={person.avatarColor}
                photo={person.avatarUrl}
                className="size-11 text-sm"
            />
            <p>
                <b>
                    {firstName(person.name)}
                    {person.you && <small>{t('meeting.person.you')}</small>}
                </b>
                <span>{person.position}</span>
            </p>
        </>
    );
}

function Item({ item, top, comparing }: { item: Drawn; top: number; comparing: boolean }) {
    const { t } = useTranslation();
    const { stretch } = useStretch();
    const { kind, task, words } = item;
    const changed = kind === 'dropped' || task?.changed;

    return (
        <li
            data-kind={kind}
            data-critical={task?.critical || undefined}
            data-changed={(comparing && changed) || undefined}
            data-same={(comparing && kind === 'task' && !changed) || undefined}
        >
            {item.before && (
                <i aria-hidden className="timeline-before" style={at({ ...item.before, y: item.y - top })} />
            )}
            <i aria-hidden className="timeline-bar" style={at({ x: item.x, width: item.width, y: item.y - top })} />
            {item.leader > 0 && words.from === 'start' && (
                <i
                    aria-hidden
                    className="timeline-leader"
                    style={at({
                        x: words.x + 1,
                        y: words.y > item.y ? item.y - top + 8 : words.y - top + 36,
                        height: Math.abs(words.y - item.y) - (words.y > item.y ? 8 : 44),
                    })}
                />
            )}
            <p className="timeline-words" data-from={words.from} style={at({ x: words.x, y: words.y - top })}>
                {kind === 'dropped' ? <s>{item.title}</s> : <b>{item.title}</b>}
                {/* An absence is as wide as its days, which the line above shows. */}
                <span className={kind === 'absence' ? 'sr-only' : undefined}>
                    {kind === 'dropped' ? (
                        t('proposal.dropped')
                    ) : (
                        <>
                            {task?.before && (
                                <>
                                    <span className="sr-only">{t('proposal.before')} </span>
                                    <s>{stretch(task.before)}</s> <span className="sr-only">{t('proposal.now')} </span>
                                </>
                            )}
                            <span data-now={task?.before ? true : undefined}>{stretch(item.stretch)}</span>
                        </>
                    )}
                </span>
            </p>
        </li>
    );
}

/** The plan in time: a row for each person, and lit what cannot slip. */
export function ProposalTimeline({ plan }: { plan: Proposal }) {
    const { t } = useTranslation();
    const { stretch, day } = useStretch();
    const root = useRef<HTMLDivElement>(null);
    const available = useWidth(root, 1210) - names;
    const drawing = drawTimeline(plan, available, stretch);
    const comparing = isChange(plan);
    const scrolls = drawing.width > available + 1;

    return (
        <div
            ref={root}
            className="timeline"
            role="region"
            aria-label={t('proposal.timeline')}
            // What scrolls has to be reached with a keyboard.
            tabIndex={scrolls ? 0 : undefined}
            data-comparing={comparing || undefined}
        >
            <div className="timeline-sheet" style={at({ width: drawing.width + names, height: drawing.height })}>
                <div className="timeline-back">
                    {drawing.ticks.map((tick) => (
                        <i key={tick.day} aria-hidden className="timeline-tick" style={at({ x: tick.x })}>
                            {tick.shown && <span>{tick.month ? day(tick.day) : dateOf(tick.day).getDate()}</span>}
                        </i>
                    ))}
                    {drawing.closed.map((closed) => (
                        <p key={closed.x} className="timeline-closed" style={at({ x: closed.x, width: closed.width })}>
                            <span>{closed.name}</span>
                        </p>
                    ))}
                    <svg aria-hidden width={drawing.width} height={drawing.height}>
                        {drawing.path.map((d) => (
                            <path key={d} d={d} />
                        ))}
                    </svg>
                    <p className="timeline-deadline" style={at({ x: drawing.deadline })}>
                        <b>{day(plan.deadline)}</b>
                        <span>{plan.label}</span>
                    </p>
                    <i aria-hidden className="timeline-end" style={at({ x: drawing.deadline, y: drawing.arrival })} />
                </div>
                <ol>
                    {drawing.rows.map((row) => (
                        <li key={row.person.id} className="timeline-row" style={at({ y: row.top, height: row.height })}>
                            {row.items
                                .filter((item) => item.kind === 'absence')
                                .map((item) => (
                                    <i
                                        key={item.key}
                                        aria-hidden
                                        className="timeline-away"
                                        style={at({ x: item.x + names, width: item.width })}
                                    />
                                ))}
                            <div className="timeline-person" style={{ marginTop: row.y - row.top - 24 }}>
                                <Person person={row.person} />
                            </div>
                            <ol>
                                {row.items.map((item) => (
                                    <Item
                                        key={`${item.kind}-${item.key}`}
                                        item={item}
                                        top={row.top}
                                        comparing={comparing}
                                    />
                                ))}
                            </ol>
                        </li>
                    ))}
                </ol>
            </div>
        </div>
    );
}
