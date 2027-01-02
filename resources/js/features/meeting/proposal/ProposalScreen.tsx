import { Mic } from 'lucide-react';
import { lazy, type ReactNode, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { MaestroFailure } from '@/components/maestro/MaestroFailure';
import { RequestError } from '@/components/form/RequestError';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { ConfirmPopover } from '@/components/ui/ConfirmPopover';
import { AskField } from '@/features/conversation/AskField';
import { useFocusOnArrival } from '@/features/conversation/useFocusOnArrival';
import type { Dictation } from '@/features/dictation/dictation';
import type { MaestroAppearance } from '@/features/maestro/savedMaestro';
import type { Proposal } from '@/features/meeting/proposal/proposal';
import { ProposalSteps } from '@/features/meeting/proposal/ProposalSteps';
import { ProposalTimeline } from '@/features/meeting/proposal/ProposalTimeline';
import { useProposalWords } from '@/features/meeting/proposal/useProposalWords';
import { type MeetingRequests, useDecision } from '@/features/meeting/requests';
import { type ApiError, maestroReason } from '@/lib/http';
import { useMediaQuery } from '@/lib/useMediaQuery';

const StandingMaestro = lazy(() =>
    import('@/features/maestro/StandingMaestro').then((loaded) => ({ default: loaded.StandingMaestro })),
);

const moods = { ready: 'attentive', thinking: 'pensive', failed: 'downcast' } as const;

interface ProposalScreenProps {
    meetingId: number;
    plan: Proposal;
    maestro: MaestroAppearance;
    accent: string;
    dictation?: Dictation;
    requests: MeetingRequests;
    /** The plan was made while the person was on the page. */
    follows: boolean;
}

/** What the person asked is refused on its own field, and the rest is explained like any other failure. */
function AskError({ error }: { error: ApiError | null }) {
    return error?.failure.kind === 'validation' ? (
        <Alert variant="error" className="mt-4">
            {Object.values(error.failure.fields)[0]}
        </Alert>
    ) : (
        <RequestError error={error} />
    );
}

/** The plan, for the person to change, approve, or reject. Nothing of it exists before they approve it. */
export function ProposalScreen({
    meetingId,
    plan,
    maestro,
    accent,
    dictation,
    requests,
    follows,
}: ProposalScreenProps) {
    const { t } = useTranslation();
    const phone = useMediaQuery('(max-width: 767px)');
    const words = useProposalWords(plan);
    const { approve, reject } = useDecision(meetingId);
    const { change } = plan;
    const status = change?.status ?? 'ready';
    const turn = `${plan.id}-${status}-${change ? 'change' : 'plan'}`;
    const title = useFocusOnArrival(turn, status !== 'thinking', follows);
    const { adjust, accept, keep, redraw } = requests;
    const busy = [adjust, accept, keep, redraw, approve, reject].some((request) => request.isPending);

    const keepButton = (
        <Button
            variant="ghost"
            loading={keep.isPending}
            disabled={busy}
            onClick={() => keep.mutate(undefined)}
            className="proposal-other"
        >
            {t('proposal.change.keep')}
        </Button>
    );

    let other: ReactNode = keepButton;
    let main: ReactNode = null;
    if (!change) {
        other = (
            <ConfirmPopover
                trigger={
                    <Button variant="ghost" disabled={busy} className="proposal-other">
                        {t('proposal.reject.button')}
                    </Button>
                }
                title={t('proposal.reject.title')}
                description={t('proposal.reject.description')}
                confirmLabel={t('proposal.reject.confirm')}
                cancelLabel={t('proposal.reject.cancel')}
                tone="danger"
                upwards
                pending={reject.isPending}
                error={reject.error}
                onOpen={reject.reset}
                onConfirm={() => reject.mutateAsync()}
            />
        );
        main = (
            <Button
                size="lg"
                loading={approve.isPending}
                disabled={busy}
                onClick={() => approve.mutate({ plan: plan.id, seal: plan.seal })}
            >
                {t('proposal.approve')}
            </Button>
        );
    } else if (status === 'ready') {
        main = (
            <Button size="lg" loading={accept.isPending} disabled={busy} onClick={() => accept.mutate(undefined)}>
                {t('proposal.change.accept')}
            </Button>
        );
    }

    return (
        <>
            <main className="proposal" aria-busy={status === 'thinking'}>
                <header className="proposal-head">
                    <div aria-hidden className="maestro-stage proposal-stage">
                        <Suspense>
                            <StandingMaestro maestro={maestro} accent={accent} mood={moods[status]} />
                        </Suspense>
                    </div>
                    <div className="proposal-words">
                        <h1 ref={title} tabIndex={-1}>
                            {status === 'thinking' ? t('proposal.change.thinking') : words.title}
                            {status === 'thinking' && (
                                <span aria-hidden className="talk-dots">
                                    <i />
                                    <i />
                                    <i />
                                </span>
                            )}
                        </h1>
                        {status === 'failed' ? (
                            <Alert variant="error" className="mt-4">
                                <MaestroFailure reason={maestroReason(change?.failure)}>
                                    {t('proposal.change.saved')}
                                </MaestroFailure>
                                <Button
                                    variant="secondary"
                                    className="mt-3"
                                    loading={redraw.isPending}
                                    disabled={busy}
                                    onClick={() => redraw.mutate(undefined)}
                                >
                                    {t('conversation.retry')}
                                </Button>
                            </Alert>
                        ) : (
                            <p>{status === 'thinking' ? t('proposal.change.meanwhile') : words.note}</p>
                        )}
                        <p role="status" className="sr-only">
                            {status === 'thinking'
                                ? t('conversation.thinking', { maestro: maestro.name })
                                : words.title}
                        </p>
                        <RequestError error={approve.error ?? accept.error ?? keep.error ?? redraw.error} />
                    </div>
                    {change?.request.text && (
                        <p className="talk-sent proposal-request">
                            {change.request.spoken && <Mic aria-hidden />}
                            <span className="sr-only">{t('proposal.change.asked')} </span>
                            {change.request.text}
                        </p>
                    )}
                </header>
                {phone ? <ProposalSteps plan={plan} /> : <ProposalTimeline plan={plan} />}
            </main>
            <footer className="proposal-foot">
                {other}
                <AskField
                    // What was asked leaves the field once it is being answered.
                    key={turn}
                    label={t('proposal.ask', { maestro: maestro.name })}
                    placeholder={change ? t('proposal.askOther') : t('proposal.ask', { maestro: maestro.name })}
                    shortPlaceholder={change ? t('proposal.askOther') : t('proposal.ask', { maestro: maestro.name })}
                    sending={adjust.isPending || status === 'thinking'}
                    dictation={dictation}
                    onSend={(text, spoken) => adjust.mutate({ text, spoken })}
                    error={<AskError error={adjust.error} />}
                />
                {main}
            </footer>
        </>
    );
}
