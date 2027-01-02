import { Link } from '@inertiajs/react';
import { ArrowRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { OpenMeeting } from '@/features/meeting/meeting';

/** The meetings the person left to go on with later. */
export function OpenMeetings({ meetings, maestroName }: { meetings: OpenMeeting[]; maestroName: string }) {
    const { t } = useTranslation();

    return (
        <section className="open-meetings" aria-labelledby="open-meetings">
            <h2 id="open-meetings">{t('projects.open.title')}</h2>
            <ul>
                {meetings.map((meeting) => (
                    <li key={meeting.id}>
                        <Link href={`/meetings/${meeting.id}`}>
                            <b>{meeting.title}</b>
                            <span>
                                {meeting.waiting
                                    ? t('projects.open.waiting')
                                    : t('projects.open.thinking', { maestro: maestroName })}
                            </span>
                            <span className="open-meetings-go">
                                {t('projects.open.resume')}
                                <ArrowRight aria-hidden />
                            </span>
                        </Link>
                    </li>
                ))}
            </ul>
        </section>
    );
}
