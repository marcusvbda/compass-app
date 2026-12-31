import { Head, usePage } from '@inertiajs/react';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Bot, Building2, Gauge, Sparkles, Users } from 'lucide-react';
import * as m from 'motion/react-m';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MaestroCharacter } from '@/components/maestro/MaestroCharacter';
import { MaestroThreads } from '@/components/maestro/MaestroThreads';
import { RequestError } from '@/components/form/RequestError';
import { Alert } from '@/components/ui/Alert';
import { ButtonLink } from '@/components/ui/ButtonLink';
import { useLogout } from '@/features/auth/useLogout';
import { createdDrawing } from '@/features/onboarding/createdDrawing';
import { drawing } from '@/features/maestro/eyePlacement';
import { type SavedMaestro, savedValues } from '@/features/maestro/savedMaestro';
import { SetupFrame, SignOutButton } from '@/features/onboarding/SetupFrame';
import { type ProgressLine, SetupProgress } from '@/features/onboarding/SetupProgress';
import { SetupStepper, setupSteps } from '@/features/onboarding/SetupStepper';
import { useSweptIn } from '@/features/onboarding/useSweptIn';
import { defaultAccent, useAccent } from '@/lib/accent';
import { useReloadOnSubscribe } from '@/lib/realtime';
import type { SharedProps } from '@/types/page';

/** What the queued work has done so far. */
export interface Setup {
    drawing: 'none' | 'pending' | 'stored' | 'failed';
    invitations: { total: number; sent: number; failed: string[] };
}

/** Long enough to read the list, and as long as anyone should wait for email. */
const shortest = 1200;
const longest = 10_000;

/** Whether the shortest and the longest waits are over. */
function useWaited() {
    const [waited, setWaited] = useState<'no' | 'enough' | 'too-long'>('no');

    useEffect(() => {
        const enough = setTimeout(() => setWaited('enough'), shortest);
        const tooLong = setTimeout(() => setWaited('too-long'), longest);

        return () => {
            clearTimeout(enough);
            clearTimeout(tooLong);
        };
    }, []);

    return waited;
}

function SummaryCard({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
    return (
        <li className="grid min-w-0 justify-items-center gap-1.5 rounded-xl border border-line bg-field px-3 py-4 [&_svg]:size-5 [&_svg]:text-brand">
            {icon}
            <span className="text-xs text-muted">{label}</span>
            <span className="line-clamp-2 max-w-full font-medium wrap-anywhere text-light">{value}</span>
        </li>
    );
}

export default function OnboardingReady({ maestro, setup }: { maestro: SavedMaestro; setup: Setup }) {
    const { workspace } = usePage<SharedProps & Record<string, unknown>>().props;
    const { t } = useTranslation();
    const logout = useLogout();
    const client = useQueryClient();
    const [drawingSent] = useState(() => createdDrawing(client));
    const waited = useWaited();
    const accent = workspace?.accentColor || defaultAccent;
    useAccent(accent);
    useReloadOnSubscribe(`workspaces.${workspace?.id}.setup`, 'setup');

    const { total, sent, failed } = setup.invitations;
    const handled = sent + failed.length;
    const settled = setup.drawing !== 'pending' && handled >= total;
    // Stays finished: a later event must not send the person back to the progress.
    const ready = useSweptIn(waited === 'too-long' || (waited === 'enough' && settled), accent);
    const saved = savedValues({
        ...maestro,
        hasDrawing: setup.drawing === 'stored',
        drawingPending: setup.drawing === 'pending',
    });
    // The browser's own copy, so that nothing else shows while the server's is on its way.
    const values =
        drawingSent && maestro.shape === 'own' && setup.drawing !== 'failed' ? { ...saved, own: drawingSent } : saved;
    const character = (mood: 'conducting' | 'cheerful') => (
        <MaestroCharacter mood={mood} eyeColor={values.eyeColor} {...drawing(values, values.shape)} />
    );

    const heading = useRef<HTMLHeadingElement>(null);
    useEffect(() => {
        if (ready) {
            heading.current?.focus();
        }
    }, [ready]);

    const signOut = (
        <SignOutButton
            loading={logout.isPending}
            disabled={logout.isPending}
            onClick={() => logout.mutate(undefined)}
        />
    );

    if (!ready) {
        const lines: ProgressLine[] = [
            { id: 'workspace', label: t('onboarding.creation.workspace'), state: 'done' },
            {
                id: 'maestro',
                label: t('onboarding.creation.maestro', { name: maestro.name }),
                state: setup.drawing === 'pending' ? 'active' : 'done',
            },
        ];
        if (total > 0) {
            lines.push({
                id: 'invitations',
                label: t('onboarding.creation.invitations', { done: handled, total }),
                state: handled >= total ? 'done' : 'active',
            });
        }

        return (
            <>
                <Head title={t('onboarding.creation.title')} />
                <SetupFrame navigation={<SetupStepper current={setupSteps.length - 2} />} actions={signOut}>
                    <SetupProgress
                        title={t('onboarding.creation.title')}
                        character={
                            <div aria-hidden className="maestro-stage" data-step="team">
                                <MaestroThreads accent={accent} />
                                <div className="maestro-stage-character">{character('conducting')}</div>
                            </div>
                        }
                        lines={lines}
                    />
                </SetupFrame>
            </>
        );
    }

    return (
        <>
            <Head title={t('onboarding.ready.pageTitle')} />
            <SetupFrame
                navigation={<SetupStepper current={setupSteps.length - 1} complete />}
                actions={signOut}
                footer={
                    <p className="flex items-center gap-3 text-sm text-muted">
                        <Sparkles
                            aria-hidden
                            className="size-8.5 shrink-0 rounded-full border border-brand/45 bg-brand/5 p-2 text-brand"
                        />
                        {t('onboarding.ready.footer', { name: maestro.name })}
                    </p>
                }
            >
                <main className="onboarding-panel" data-layout="centered">
                    <p className="rounded-lg border border-success/50 px-3 py-1 text-xs tracking-wider text-success uppercase">
                        {t('onboarding.ready.badge')}
                    </p>
                    <div aria-hidden className="maestro-stage" data-step="team">
                        <MaestroThreads accent={accent} />
                        <m.div
                            className="maestro-stage-character"
                            animate={{ y: [0, -22, 0] }}
                            transition={{ duration: 0.7, repeat: Infinity, repeatDelay: 0.9, ease: 'easeInOut' }}
                        >
                            {character('cheerful')}
                        </m.div>
                    </div>
                    <h1
                        ref={heading}
                        tabIndex={-1}
                        className="relative text-[1.75rem] font-medium text-balance outline-none"
                    >
                        {t('onboarding.ready.title')}
                    </h1>
                    <p className="mt-2 max-w-[52ch] font-[350] text-muted">
                        {t('onboarding.ready.description', { name: maestro.name })}
                    </p>
                    <ul className="mt-6 grid w-full grid-cols-2 gap-3 md:grid-cols-4">
                        <SummaryCard
                            icon={<Building2 aria-hidden />}
                            label={t('onboarding.ready.cards.workspace')}
                            value={workspace?.name ?? ''}
                        />
                        <SummaryCard
                            icon={<Bot aria-hidden />}
                            label={t('onboarding.ready.cards.maestro')}
                            value={maestro.name}
                        />
                        <SummaryCard
                            icon={<Gauge aria-hidden />}
                            label={t('onboarding.ready.cards.autonomy')}
                            value={t(`onboarding.autonomy.levels.${maestro.autonomy}.label`)}
                        />
                        <SummaryCard
                            icon={<Users aria-hidden />}
                            label={t('onboarding.ready.cards.team')}
                            value={
                                total > 0
                                    ? t('onboarding.ready.invited', { count: total })
                                    : t('onboarding.ready.alone')
                            }
                        />
                    </ul>
                    <div className="grid w-full max-w-xl gap-3 text-left empty:hidden [&:not(:empty)]:mt-4">
                        {failed.length > 0 && (
                            <Alert variant="error">
                                {t('onboarding.ready.failed', { count: failed.length, emails: failed.join(', ') })}
                            </Alert>
                        )}
                        {handled < total && <Alert>{t('onboarding.ready.pending')}</Alert>}
                        {setup.drawing === 'failed' && (
                            <Alert variant="error">{t('onboarding.ready.drawingFailed', { name: maestro.name })}</Alert>
                        )}
                        <RequestError error={logout.error} />
                    </div>
                    <ButtonLink href="/" className="mt-6 min-w-48">
                        {t('onboarding.ready.start')}
                        <ArrowRight aria-hidden className="size-4" />
                    </ButtonLink>
                    <p className="mt-3 text-xs text-muted">{t('onboarding.ready.hint')}</p>
                </main>
            </SetupFrame>
        </>
    );
}
