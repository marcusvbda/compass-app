import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { AskField } from '@/components/ui/AskField';
import { Button } from '@/components/ui/Button';
import { Land } from '@/features/projects/Land';
import type { LandHandle } from '@/features/projects/useLand';
import { useUnfinished } from '@/lib/useUnfinished';

/** For an owner with no project yet: the question is the page, and the way leaves from the field. */
export function FirstProject({ maestroName, accent }: { maestroName: string; accent: string }) {
    const { t } = useTranslation();
    const unfinished = useUnfinished();
    const land = useRef<LandHandle>(null);

    return (
        <main className="projects" data-role="owner">
            <h1>{t('projects.owner.title')}</h1>
            <p className="projects-lede">{t('projects.owner.description', { maestro: maestroName })}</p>
            <Land ref={land} variant="ask" accent={accent} />
            <AskField
                variant="hero"
                label={t('projects.owner.field')}
                placeholder={t('projects.owner.example')}
                shortPlaceholder={t('projects.owner.shortExample')}
                onSend={(goal) => {
                    if (goal.trim()) {
                        unfinished('project-start-conversation');
                    }
                }}
                onVoice={() => unfinished('project-start-voice')}
                onType={() => land.current?.spark()}
            />
            <div className="projects-other">
                <p>{t('projects.owner.manualHint')}</p>
                <Button variant="secondary" onClick={() => unfinished('project-start-manual')}>
                    {t('projects.owner.manual')}
                </Button>
            </div>
        </main>
    );
}
