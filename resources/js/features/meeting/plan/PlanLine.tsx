import { type CSSProperties, useId, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { Line, TurnKind } from '@/features/meeting/meeting';
import { branchPath, forkOf, onBranch } from '@/features/meeting/plan/branches';
import { placeLabels, placeOnBranch, type Side, stretchOf } from '@/features/meeting/plan/placeLabels';
import { usePlanWords } from '@/features/meeting/plan/usePlanWords';
import { useWidth } from '@/lib/useWidth';

/** Half the height of the drawing, where the line is. */
const middle = 44;
/** How far a branch runs from the line. */
const spread = 32;
/** Where a branch has left the line far enough for a label to go past it. */
const clear = 80;
/** A mark that moved less than this stays where it was, for the eyes. */
const noticeable = 0.03;

interface PlanLineProps {
    line: Line;
    asking: TurnKind | undefined;
    /** As the line was, when what is shown is a change. */
    before?: Line;
}

const place = (at: number) => ({ '--at': at }) as CSSProperties;

/** The way from today to the end, with the states the project goes through. */
export function PlanLine({ line, asking, before }: PlanLineProps) {
    const { t } = useTranslation();
    const root = useRef<HTMLDivElement>(null);
    const width = useWidth(root, 1200);
    const words = usePlanWords(line, asking);
    const lit = useId();
    const { milestones } = line;
    const end = line.end?.at ?? 1;
    const fork = forkOf(milestones);
    const shared = milestones.filter(({ path }) => !fork || !path);
    const endWords = stretchOf(end, words.end.length > words.endNote.length ? words.end : words.endNote, width);
    const sides = placeLabels(shared, width, [
        { ...stretchOf(0, t('meeting.plan.today'), width), side: 'above' },
        { ...endWords, side: 'below' },
        // A branch has its words on the line itself.
        ...(fork
            ? (['above', 'below'] satisfies Side[]).map((side) => ({
                  from: fork.from * width + clear,
                  to: fork.to * width - clear,
                  side,
              }))
            : []),
    ]);
    const straight = fork
        ? `M 0 ${middle} L ${fork.from * width} ${middle} M ${fork.to * width} ${middle} L ${width} ${middle}`
        : `M 0 ${middle} L ${width} ${middle}`;
    const branches = fork?.branches.map((branch) => ({
        ...branch,
        marks: branch.milestones.map((milestone) => ({
            ...milestone,
            at: onBranch(milestone.at * width, fork.from * width, fork.to * width) / width,
        })),
        drawing: branchPath(fork.from * width, fork.to * width, middle + branch.offset * spread, middle),
    }));
    const moved = milestones.flatMap((milestone) => {
        const old = before?.milestones.find(({ key }) => key === milestone.key);

        return old && Math.abs(old.at - milestone.at) > noticeable
            ? [{ key: milestone.key, from: old.at, to: milestone.at }]
            : [];
    });
    const spare = before && line.slack && line.slack > 0 ? line.slack : 0;
    const lastMark = Math.max(0, ...milestones.map(({ at }) => at));

    const paths = (
        <>
            <path d={straight} />
            {branches?.map((branch) => (
                <path key={branch.name} d={branch.drawing} />
            ))}
        </>
    );

    return (
        <div ref={root} className="line" data-asking={asking}>
            <svg aria-hidden width={width} height={middle * 2} viewBox={`0 0 ${width} ${middle * 2}`}>
                <clipPath id={lit}>
                    <rect
                        className="line-lit"
                        width={width}
                        height={middle * 2}
                        style={{ '--lit': line.lit } as CSSProperties}
                    />
                </clipPath>
                <g className="line-ahead">{paths}</g>
                <g className="line-done" clipPath={`url(#${lit})`}>
                    {paths}
                </g>
                {moved.map(({ key, from, to }) => {
                    const top = Math.max(6, middle - 20 - Math.abs(from - to) * 40);

                    return (
                        <path
                            key={key}
                            className="line-moved"
                            d={`M ${from * width} ${middle - 9} C ${from * width} ${top}, ${to * width} ${top}, ${to * width} ${middle - 11} m -4 -5 l 4 5 l 5 -4`}
                        />
                    );
                })}
            </svg>
            <ol>
                <li className="line-today" style={place(0)}>
                    <span data-side="above">{t('meeting.plan.today')}</span>
                </li>
                {shared.map((milestone, index) => {
                    const note = words.milestone(milestone);

                    return (
                        <li
                            key={milestone.key}
                            style={place(milestone.at)}
                            title={sides[index] ? undefined : milestone.label}
                            data-settled={milestone.settled || undefined}
                            data-late={milestone.late > 0 || undefined}
                        >
                            <span data-side={sides[index] ?? 'hidden'}>
                                {milestone.label}
                                {note && <small>{note}</small>}
                            </span>
                        </li>
                    );
                })}
                {branches?.map((branch) =>
                    branch.marks.map((milestone, index) => {
                        const next = branch.marks[index + 1]?.at ?? fork?.to ?? 1;
                        const side = placeOnBranch(
                            milestone.at * width,
                            // The name of the way goes with its first mark, in a frame of its own.
                            index === 0 ? `${branch.name}    ${milestone.label}` : milestone.label,
                            (branch.marks[index - 1]?.at ?? fork?.from ?? 0) * width + clear / 2,
                            branch.offset > 0 ? Math.min(next * width, endWords.from) : next * width,
                        );

                        return (
                            <li
                                key={milestone.key}
                                className="line-branch"
                                style={
                                    {
                                        ...place(milestone.at),
                                        '--offset': `${branch.offset * spread}px`,
                                    } as CSSProperties
                                }
                                data-settled={milestone.settled || undefined}
                            >
                                <span data-side={side ?? 'hidden'}>
                                    {index === 0 && <b>{branch.name}</b>}
                                    {milestone.label}
                                </span>
                            </li>
                        );
                    }),
                )}
                {before &&
                    moved.map(({ key, from }) => (
                        <li key={`${key}-before`} aria-hidden className="line-before" style={place(from)} />
                    ))}
                {spare > 0 && (
                    <li className="line-spare" style={place((lastMark + end) / 2)}>
                        <span data-side="below">{t('meeting.plan.spare', { count: spare })}</span>
                    </li>
                )}
                <li className="line-end" style={place(end)} data-firm={line.end?.firm || undefined}>
                    <span data-side="below">
                        {words.end}
                        <small>{words.endNote}</small>
                    </span>
                </li>
            </ol>
        </div>
    );
}
