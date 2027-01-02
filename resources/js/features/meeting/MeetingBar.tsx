import { Link } from '@inertiajs/react';
import { Check, Pencil, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { AppLogo } from '@/components/brand/AppLogo';
import type { Topic } from '@/features/meeting/meeting';

interface MeetingBarProps {
    appName: string;
    topics: Topic[];
    /** The turn being changed. */
    revising: number | null;
    disabled: boolean;
    onRevise: (turnId: number) => void;
}

/** What was already talked about, which is also the way back to each subject. It never says how much is left. */
export function MeetingBar({ appName, topics, revising, disabled, onRevise }: MeetingBarProps) {
    const { t } = useTranslation();

    return (
        <header className="meeting-bar">
            <div className="meeting-bar-start">
                <AppLogo name={appName} />
                <p>{t('meeting.new')}</p>
            </div>
            {topics.length > 0 && (
                <nav aria-label={t('meeting.topics')}>
                    <ol>
                        {topics.map((topic) => {
                            const turn = topic.turn?.id;
                            const changing = turn !== undefined && turn === revising;

                            return (
                                <li
                                    key={turn ?? 'current'}
                                    aria-current={changing || (topic.current && revising === null) ? 'step' : undefined}
                                    data-state={changing ? 'changing' : topic.current ? 'current' : 'done'}
                                >
                                    {turn === undefined ? (
                                        <span>{topic.label}</span>
                                    ) : (
                                        <button
                                            type="button"
                                            aria-label={t('meeting.change', { topic: topic.label })}
                                            disabled={disabled}
                                            onClick={() => onRevise(turn)}
                                        >
                                            {changing ? (
                                                <Pencil aria-hidden />
                                            ) : (
                                                <Check aria-hidden strokeWidth={2.5} />
                                            )}
                                            <span>{topic.label}</span>
                                        </button>
                                    )}
                                </li>
                            );
                        })}
                    </ol>
                </nav>
            )}
            <Link href="/projects" className="meeting-leave">
                <X aria-hidden />
                <span>{t('meeting.leave')}</span>
            </Link>
        </header>
    );
}
