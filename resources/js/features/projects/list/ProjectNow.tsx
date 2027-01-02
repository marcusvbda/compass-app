import { Trans, useTranslation } from 'react-i18next';
import { Avatar } from '@/components/ui/Avatar';
import type { Now } from '@/features/projects/list/projects';
import { useWhen } from '@/features/projects/list/useWhen';
import type { Day } from '@/lib/day';
import { firstName } from '@/lib/personName';

/** A task in the middle of a sentence. An acronym keeps its letters. */
function inSentence(task: string, language: string) {
    const [first = '', second = ''] = task;

    return second !== second.toLocaleLowerCase(language)
        ? task
        : first.toLocaleLowerCase(language) + task.slice(first.length);
}

interface ProjectNowProps {
    now: Now;
    today: Day;
    /** It stands out, and waits for who is reading. */
    yourTurn?: boolean;
    /** Everything in the list is theirs, so their own face says nothing. */
    alone?: boolean;
}

/** What is happening in a project: who does what, and until when. */
export function ProjectNow({ now, today, yourTurn = false, alone = false }: ProjectNowProps) {
    const { i18n } = useTranslation();
    const { when, dated } = useWhen(today);
    const { person, stage } = now;
    const shown = person && !yourTurn && !(alone && person.you) ? person : null;
    const who = !person ? 'nobody' : now.found ? 'found' : 'someone';

    return (
        <p className="project-now">
            {shown && (
                <Avatar
                    name={shown.name}
                    seed={String(shown.id)}
                    color={shown.avatarColor}
                    photo={shown.avatarUrl}
                    className="size-6 text-[0.5625rem]"
                />
            )}
            {shown && who === 'someone' && <span className="sr-only">{shown.name}: </span>}
            <Trans
                i18nKey={
                    yourTurn ? 'projects.now.until.yours' : `projects.now.${stage === 'next' ? 'next' : 'until'}.${who}`
                }
                values={{
                    name: person && firstName(person.name),
                    task: who === 'someone' && !yourTurn ? now.task : inSentence(now.task, i18n.language),
                    day: stage === 'next' ? dated(now.day) : when(now.day),
                }}
                components={{
                    who: who === 'found' ? <mark /> : <b />,
                    task: <span className="project-task" />,
                    rest: <span />,
                }}
            />
        </p>
    );
}
