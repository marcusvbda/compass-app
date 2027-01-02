import { type CSSProperties, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import type { Shortage, Way } from '@/features/meeting/meeting';
import { type Day, dateOf, dayText } from '@/lib/day';

interface DeadlineAnswerProps {
    shortage: Shortage;
    today: Day;
    sending: boolean;
    disabled: boolean;
    onChoose: (way: Way['way']) => void;
    onCorrect: () => void;
}

/** A day that does not fit: what waits in line, how much is missing, and the ways out that fit. */
export function DeadlineAnswer({ shortage, today, sending, disabled, onChoose, onCorrect }: DeadlineAnswerProps) {
    const { t, i18n } = useTranslation();
    const [chosen, setChosen] = useState<Way['way']>();
    const { available, needed, missing, queue, parallel } = shortage;
    const day = dayText(shortage.day, i18n.language, { today });
    const list = new Intl.ListFormat(i18n.language, { type: 'conjunction' });

    return (
        <div className="shortage">
            <div className="shortage-head">
                <p>
                    <Trans
                        i18nKey="meeting.deadline.available"
                        count={available}
                        values={{ day }}
                        components={[<b key="count" />]}
                    />
                </p>
                <p data-missing>
                    <Trans i18nKey="meeting.deadline.missing" count={missing} components={[<b key="count" />]} />
                </p>
            </div>
            <div className="queue" style={{ '--deadline': available / needed } as CSSProperties}>
                <ol>
                    {queue.map((stage, index) => {
                        const before = queue.slice(0, index).reduce((days, earlier) => days + earlier.days, 0);
                        // How much of the stage is before the day.
                        const inside = Math.min(1, Math.max(0, (available - before) / stage.days));

                        return (
                            <li
                                key={stage.key || `wait-${before}`}
                                data-wait={stage.wait || undefined}
                                style={{ flexGrow: stage.days, '--inside': inside } as CSSProperties}
                            >
                                <span className="queue-days" data-late={inside < 0.5 || undefined}>
                                    {stage.days}
                                </span>
                                <span className="queue-name">{stage.name}</span>
                            </li>
                        );
                    })}
                </ol>
                <i aria-hidden />
            </div>
            <p className="shortage-note">
                <Trans i18nKey="meeting.deadline.queue" count={needed} components={[<b key="count" />]} />{' '}
                {parallel.length > 0 &&
                    t('meeting.deadline.parallel', { count: parallel.length, stages: list.format(parallel) })}{' '}
                {t('meeting.stages.estimated')}{' '}
                <button type="button" className="talk-link" disabled={disabled} onClick={onCorrect}>
                    {t('meeting.stages.correct')}
                </button>
            </p>
            <div className="ways">
                {shortage.ways.map((way) => {
                    const number = dateOf(way.day).getDate();

                    return (
                        <div key={way.way} className="way">
                            <h2>
                                {way.title ||
                                    t('meeting.deadline.moveTitle', {
                                        day: dayText(way.day, i18n.language, { today }),
                                    })}
                            </h2>
                            {way.consequence && <p>{way.consequence}</p>}
                            <p className="way-count">
                                <Trans
                                    i18nKey="meeting.deadline.needed"
                                    count={way.needed}
                                    components={[<b key="count" />]}
                                />{' '}
                                {way.slack > 0
                                    ? t('meeting.deadline.spare', { count: way.slack })
                                    : t('meeting.deadline.noSpare')}
                            </p>
                            <Button
                                variant="secondary"
                                loading={sending && chosen === way.way}
                                disabled={disabled}
                                onClick={() => {
                                    setChosen(way.way);
                                    onChoose(way.way);
                                }}
                            >
                                {way.submit || t('meeting.deadline.moveSubmit', { day: number })}
                            </Button>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
