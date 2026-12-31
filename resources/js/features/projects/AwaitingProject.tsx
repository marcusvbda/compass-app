import { useTranslation } from 'react-i18next';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { Land } from '@/features/projects/Land';

/** For an operator in no project: there is nothing to do but wait, so the way comes to them. */
export function AwaitingProject({ hasPhoto, accent }: { hasPhoto: boolean; accent: string }) {
    const { t } = useTranslation();

    return (
        <main className="projects" data-role="operator">
            <h1>{t('projects.operator.title')}</h1>
            <p className="projects-lede">{t('projects.operator.description')}</p>
            <Land variant="wait" accent={accent} />
            {!hasPhoto && (
                <div className="projects-other">
                    <p>{t('projects.operator.photoHint')}</p>
                    <ButtonLink href="/settings/account" variant="secondary" size="md">
                        {t('projects.operator.completeProfile')}
                    </ButtonLink>
                </div>
            )}
        </main>
    );
}
