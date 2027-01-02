import { Link, router } from '@inertiajs/react';
import { ArrowRight } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import type { ProjectPage } from '@/features/projects/projects';
import { dayText } from '@/lib/day';

/** The projects the person may see, a page at a time. */
export function ProjectList({ projects }: { projects: ProjectPage }) {
    const { t, i18n } = useTranslation();
    const [loading, setLoading] = useState(false);
    const thisYear = String(new Date().getFullYear());

    const more = () =>
        router.reload({
            only: ['projects'],
            data: { cursor: projects.next_cursor },
            // The address stays the one of the whole list.
            preserveUrl: true,
            onStart: () => setLoading(true),
            onFinish: () => setLoading(false),
        });

    return (
        <section className="open-meetings project-list" aria-labelledby="project-list">
            <h2 id="project-list">{t('projects.list.title')}</h2>
            <ul>
                {projects.data.map((project) => (
                    <li key={project.id}>
                        <Link href={`/projects/${project.id}`}>
                            <b>{project.name}</b>
                            <span>
                                {t('projects.list.end', {
                                    label: project.endLabel || t('board.end'),
                                    day: dayText(project.endsOn, i18n.language, { today: thisYear }),
                                })}
                            </span>
                            <ArrowRight aria-hidden className="open-meetings-go" />
                        </Link>
                    </li>
                ))}
            </ul>
            {projects.next_cursor && (
                <Button variant="secondary" loading={loading} onClick={more}>
                    {t('projects.list.more')}
                </Button>
            )}
        </section>
    );
}
