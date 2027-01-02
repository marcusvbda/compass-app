import { type CSSProperties, lazy, Suspense, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { MoreButton } from '@/components/ui/MoreButton';
import { AskField } from '@/features/conversation/AskField';
import { useDictation } from '@/features/dictation/useDictation';
import type { MaestroAppearance } from '@/features/maestro/savedMaestro';
import type { BoardPerson, BoardTask, ProjectBoard } from '@/features/projects/board/board';
import { useFirstWords } from '@/features/projects/board/useFirstWords';
import { forgetStart, isJustStarted } from '@/features/projects/justStarted';
import { capitalized, dayText } from '@/lib/day';
import { firstName } from '@/lib/personName';
import { useNumberWord } from '@/lib/useNumberWord';
import { useStretch } from '@/lib/useStretch';
import { useUnfinished } from '@/lib/useUnfinished';

const StandingMaestro = lazy(() =>
    import('@/features/maestro/StandingMaestro').then((loaded) => ({ default: loaded.StandingMaestro })),
);
const TaskMenu = lazy(() =>
    import('@/features/projects/board/TaskMenu').then((loaded) => ({ default: loaded.TaskMenu })),
);
const ProjectMenu = lazy(() =>
    import('@/features/projects/board/ProjectMenu').then((loaded) => ({ default: loaded.ProjectMenu })),
);

function Doer({ person }: { person: BoardPerson | undefined }) {
    const { t } = useTranslation();

    if (!person) {
        return <p className="task-person">{t('board.nobody')}</p>;
    }

    return (
        <p className="task-person">
            <Avatar
                name={person.name}
                seed={String(person.id)}
                color={person.avatarColor}
                photo={person.avatarUrl}
                className="size-7 text-[0.6875rem]"
            />
            <span>{person.you ? t('board.you') : firstName(person.name)}</span>
        </p>
    );
}

interface TaskCardProps {
    task: BoardTask;
    person: BoardPerson | undefined;
    manages: boolean;
    /** The next one to do, which stands out among those still to do. */
    next: boolean;
}

function TaskCard({ task, person, manages, next }: TaskCardProps) {
    const { t, i18n } = useTranslation();
    const { stretch } = useStretch();
    const unfinished = useUnfinished();
    const own = person?.you ?? false;
    const acts = own || manages;

    return (
        <li className="task" data-next={next || undefined}>
            <h3>
                {task.title}
                {task.critical && <span className="sr-only">{t('board.task.critical')}</span>}
            </h3>
            {next && task.details && <p className="task-details">{task.details}</p>}
            {acts && (
                <MoreButton
                    label={t('board.task.options', { task: task.title })}
                    className="task-more"
                    menu={(trigger) => <TaskMenu trigger={trigger} title={task.title} own={own} manages={manages} />}
                />
            )}
            <div className="task-foot">
                <Doer person={person} />
                <p className="task-days">
                    {next
                        ? t('board.until', { day: dayText(task.endsOn, i18n.language, { style: 'long' }) })
                        : stretch({ start: task.startsOn, end: task.endsOn })}
                </p>
                {next && acts && <Button onClick={() => unfinished('task-move')}>{t('board.task.start')}</Button>}
            </div>
        </li>
    );
}

/** Whether this is the first time the project opens, right after it was approved. */
function useFirstOpening(project: number) {
    const [first] = useState(() => isJustStarted(project));
    useEffect(() => forgetStart(), []);

    return first;
}

interface BoardScreenProps {
    board: ProjectBoard;
    maestro: MaestroAppearance;
    accent: string;
    manages: boolean;
    /** Whether the server can turn speech into text. */
    dictation: boolean;
}

/** The board of a project: each column starts at its point of the line that leads to the end. */
export function BoardScreen({ board, maestro, accent, manages, dictation }: BoardScreenProps) {
    const { t, i18n } = useTranslation();
    const numberWord = useNumberWord();
    const unfinished = useUnfinished();
    const voice = useDictation(dictation);
    const first = useFirstOpening(board.id);
    const firstWords = useFirstWords(board);
    const personOf = ({ personId }: BoardTask) => board.people.find((person) => person.id === personId);
    const people = board.people.length;
    const tasks = board.tasks.length;

    return (
        <main className="board">
            <header className="board-head">
                <div>
                    <h1>{board.name}</h1>
                    <p>
                        {capitalized(
                            t('board.summary', {
                                count: people,
                                tasks: t('count.tasks', { count: tasks, number: numberWord(tasks) }),
                                people: t('count.people', { count: people, number: numberWord(people) }),
                                label: board.endLabel || t('board.end'),
                                day: dayText(board.endsOn, i18n.language, { today: board.today }),
                            }),
                            i18n.language,
                        )}
                    </p>
                </div>
                {first && firstWords && (
                    <div className="board-maestro">
                        <div className="board-bubble" role="status">
                            <p className="talk-name">{maestro.name}</p>
                            <p>{firstWords}</p>
                        </div>
                        <div aria-hidden className="maestro-stage board-stage">
                            <Suspense>
                                <StandingMaestro maestro={maestro} accent={accent} />
                            </Suspense>
                        </div>
                    </div>
                )}
                {manages && (
                    <MoreButton
                        label={t('board.options')}
                        className="board-more"
                        menu={(trigger) => <ProjectMenu trigger={trigger} name={board.name} />}
                    />
                )}
            </header>
            <div className="board-columns" style={{ '--others': board.columns.length - 1 } as CSSProperties}>
                {board.columns.map((column) => {
                    const own = board.tasks.filter((task) => task.columnId === column.id);

                    return (
                        <section
                            key={column.id}
                            aria-labelledby={`column-${column.id}`}
                            className="board-column"
                            data-place={column.place}
                            style={{ '--column': column.color ?? 'var(--color-brand)' } as CSSProperties}
                        >
                            <h2 id={`column-${column.id}`}>
                                {column.name} <span>{own.length}</span>
                            </h2>
                            {own.length > 0 ? (
                                <div className="board-tasks">
                                    <ul>
                                        {own.map((task) => (
                                            <TaskCard
                                                key={task.id}
                                                task={task}
                                                person={personOf(task)}
                                                manages={manages}
                                                next={task.id === board.next}
                                            />
                                        ))}
                                    </ul>
                                </div>
                            ) : (
                                <p className="board-empty">{column.description || t(`board.empty.${column.place}`)}</p>
                            )}
                        </section>
                    );
                })}
                <i aria-hidden className="board-end" />
            </div>
            <div className="board-foot">
                <AskField
                    label={t('board.ask', { maestro: maestro.name })}
                    placeholder={t('board.ask', { maestro: maestro.name })}
                    shortPlaceholder={t('board.askShort', { maestro: maestro.name })}
                    dictation={voice}
                    onSend={() => unfinished('project-ask-maestro')}
                />
            </div>
        </main>
    );
}
