import { lazy, type ReactNode, Suspense, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { MaestroFailure } from '@/components/maestro/MaestroFailure';
import { RequestError } from '@/components/form/RequestError';
import { Alert } from '@/components/ui/Alert';
import { Conversation } from '@/features/conversation/Conversation';
import type { ConversationState, ConversationTurn } from '@/features/conversation/turn';
import { useDictation } from '@/features/dictation/useDictation';
import { isAnswered, submitLabel, suggestedAnswer } from '@/features/meeting/answer';
import { RevisionAnswer } from '@/features/meeting/answers/RevisionAnswer';
import { TurnAnswer } from '@/features/meeting/answers/TurnAnswer';
import type { AnswerValue, Meeting, Turn } from '@/features/meeting/meeting';
import { MeetingBar } from '@/features/meeting/MeetingBar';
import { PlanStrip } from '@/features/meeting/plan/PlanStrip';
import { type AnswerBody, useMeetingRequests } from '@/features/meeting/requests';
import { useSpeech } from '@/features/meeting/useSpeech';
import type { MaestroAppearance } from '@/features/maestro/savedMaestro';
import { type ApiError, maestroReason } from '@/lib/http';
import { useConnected } from '@/lib/realtime';
import { useMediaQuery } from '@/lib/useMediaQuery';
import { useUnfinished } from '@/lib/useUnfinished';

// A meeting is long before it has a plan, and its first load has no room for one.
const ProposalScreen = lazy(() =>
    import('@/features/meeting/proposal/ProposalScreen').then((loaded) => ({ default: loaded.ProposalScreen })),
);
const PlanSheet = lazy(() =>
    import('@/features/meeting/plan/PlanSheet').then((loaded) => ({ default: loaded.PlanSheet })),
);
const StagesDialog = lazy(() =>
    import('@/features/meeting/StagesDialog').then((loaded) => ({ default: loaded.StagesDialog })),
);

/** An answer on its way to being changed. Turn 0 is the goal. */
interface Changing {
    turn: number;
    /** What its control starts with. */
    value: AnswerValue;
}

interface MeetingScreenProps {
    meeting: Meeting;
    maestro: MaestroAppearance;
    accent: string;
    appName: string;
    workspaceId: number | undefined;
    /** Whether the server can turn speech into text. */
    dictation: boolean;
}

/** An answer that the server refused is explained next to it. */
function AnswerError({ error }: { error: ApiError | null }) {
    if (error?.failure.kind === 'validation') {
        return (
            <Alert variant="error" className="mt-4">
                {error.failure.fields.answer ?? Object.values(error.failure.fields)[0]}
            </Alert>
        );
    }

    return <RequestError error={error} />;
}

/** The meeting: the maestro asks, the person answers, and the plan takes shape below. */
export function MeetingScreen({ meeting, maestro, accent, appName, workspaceId, dictation }: MeetingScreenProps) {
    const { t } = useTranslation();
    const phone = useMediaQuery('(max-width: 767px)');
    const connected = useConnected();
    const unfinished = useUnfinished();
    const voice = useDictation(dictation);
    const speech = useSpeech(workspaceId, meeting.id, meeting.round);
    const requests = useMeetingRequests(meeting.id, meeting.plan?.id);
    const [changing, setChanging] = useState<Changing | null>(null);
    const [draft, setDraft] = useState<{ of: string; value: AnswerValue }>({ of: '', value: {} });
    const [correcting, setCorrecting] = useState(false);

    const { revision, turn, plan: proposal } = meeting;
    const [openedPlanned] = useState(Boolean(proposal && !proposal.late));
    const late = proposal?.late;
    // A plan made for the first time answers no request.
    const asked = proposal?.change?.request.text ? proposal.change.request : undefined;
    const pending = Object.values(requests).some((request) => request.isPending);
    const topicOf = (id: number) => meeting.topics.find((topic) => topic.turn?.id === id);

    /** Opens an answer to be changed. The decision over a day is made again from the day itself. */
    const revise = (id: number, value?: AnswerValue) => {
        const topic =
            topicOf(id) ?? (id === 0 ? undefined : meeting.topics.findLast((other) => other.turn?.kind === 'date'));
        requests.consider.reset();
        setChanging({ turn: topic?.turn?.id ?? 0, value: value ?? topic?.value ?? {} });
    };

    const leave = () => {
        if (!revision) {
            setChanging(null);

            return;
        }
        requests.leave.mutate(undefined, { onSuccess: () => setChanging(null) });
    };

    const leaveLink = (
        <button type="button" className="talk-link" disabled={pending} onClick={leave}>
            {t('meeting.revision.leave')}
        </button>
    );

    const shared = { maestro, accent, dictation: voice, sending: pending };

    /** A question with its control, for an answer now or for another in the place of an old one. */
    const asking = (
        about: Turn,
        {
            id,
            from,
            send,
            request,
            ...rest
        }: {
            id: string;
            from: AnswerValue;
            send: (body: AnswerBody) => void;
            request: { error: ApiError | null };
            words?: Partial<ConversationTurn>;
            label?: string;
            aside?: ReactNode;
        },
    ) => {
        const value = draft.of === id ? draft.value : from;
        const label = rest.label && submitLabel(about, value, t) ? rest.label : submitLabel(about, value, t);
        const closing = about.kind === 'close';
        const error = closing ? (requests.build.error ?? request.error) : request.error;

        return (
            <Conversation
                {...shared}
                turn={{ ...about, id, ...rest.words }}
                state={{ status: 'asking' }}
                sent={rest.words ? undefined : about === late ? asked : (meeting.sent ?? undefined)}
                closing={closing}
                otherAnswer={closing ? t('meeting.close.more') : undefined}
                wordsSubmit={rest.label}
                openOnly={about.kind === 'text'}
                aside={rest.aside}
                submit={
                    label
                        ? {
                              label,
                              disabled: !closing && !isAnswered(about, value),
                              onSubmit: () => {
                                  if (closing) {
                                      requests.build.mutate(undefined);
                                  } else if (about.options?.[value.option ?? -1]?.routine) {
                                      unfinished('meeting-build-routine');
                                  } else {
                                      send(value);
                                  }
                              },
                          }
                        : undefined
                }
                onOwnWords={send}
                error={<AnswerError error={error} />}
            >
                <div key={id} className="meeting-control">
                    <TurnAnswer
                        meeting={meeting}
                        turn={about}
                        value={value}
                        sending={pending}
                        onChange={(next) => setDraft({ of: id, value: next })}
                        onSend={send}
                        onRevise={revise}
                        onCorrect={() => setCorrecting(true)}
                    />
                </div>
            </Conversation>
        );
    };

    /** The failure of a call to the maestro. What the person said is saved. */
    const failed = (
        reason: string | undefined,
        retry: () => void,
        retrying: boolean,
    ): Extract<ConversationState, { status: 'failed' }> => ({
        status: 'failed',
        message: <MaestroFailure reason={maestroReason(reason)}>{t('meeting.saved')}</MaestroFailure>,
        onRetry: retry,
        retrying,
    });

    /** A plan that does not fit its day is never shown: what has to give is decided first. */
    const decidingPlan = ({ change, kept, id }: NonNullable<Meeting['plan']>, about: Turn) => {
        const aside = kept && (
            <button
                type="button"
                className="talk-link"
                disabled={pending}
                onClick={() => requests.keep.mutate(undefined)}
            >
                {t('proposal.change.keep')}
            </button>
        );
        if (change && change.status !== 'ready') {
            return (
                <Conversation
                    {...shared}
                    turn={{ ...about, id: `plan-${id}-${change.status}` }}
                    state={
                        change.status === 'failed'
                            ? {
                                  ...failed(
                                      change.failure,
                                      () => requests.redraw.mutate(undefined),
                                      requests.redraw.isPending,
                                  ),
                                  sent: asked,
                              }
                            : { status: 'thinking', sent: asked }
                    }
                    aside={aside}
                    error={<AnswerError error={requests.redraw.error ?? requests.keep.error} />}
                />
            );
        }

        return asking(about, {
            id: `plan-${id}`,
            from: {},
            send: ({ way, text, spoken = false }) => {
                if (way) {
                    requests.choose.mutate(way);
                } else if (text) {
                    requests.adjust.mutate({ text, spoken });
                }
            },
            request: { error: requests.choose.error ?? requests.adjust.error ?? requests.keep.error },
            aside,
        });
    };

    const conversation = () => {
        if (proposal && late) {
            return decidingPlan(proposal, late);
        }
        if (changing) {
            const topic = topicOf(changing.turn);
            const consider = (body: AnswerBody) =>
                requests.consider.mutate({ turn: changing.turn, body }, { onSuccess: () => setChanging(null) });
            const goal: Turn = {
                id: 0,
                kind: 'text',
                topic: '',
                speech: t('meeting.revision.goalSpeech', { goal: meeting.goal.text }),
                question: t('meeting.revision.goalQuestion'),
                openQuestion: '',
                submit: '',
            };

            return asking(topic?.turn ?? goal, {
                // Another value to start from is another control.
                id: `change-${changing.turn}-${JSON.stringify(changing.value)}`,
                from: changing.value,
                send: consider,
                request: requests.consider,
                words: topic ? { speech: t('meeting.revision.speech') } : {},
                label: t('meeting.revision.see'),
                aside: leaveLink,
            });
        }
        if (revision) {
            const topic = topicOf(revision.turnId);
            const about = { id: `revision-${revision.id}`, speech: revision.speech, question: revision.question };
            if (revision.status === 'failed') {
                return (
                    <Conversation
                        {...shared}
                        turn={about}
                        state={{
                            ...failed(
                                revision.failure,
                                () => requests.reconsider.mutate(revision.id),
                                requests.reconsider.isPending,
                            ),
                            sent: revision.answer,
                        }}
                        aside={leaveLink}
                    />
                );
            }
            if (revision.status === 'thinking') {
                return (
                    <Conversation
                        {...shared}
                        turn={about}
                        state={{ status: 'thinking', sent: revision.answer }}
                        aside={leaveLink}
                    />
                );
            }

            return (
                <Conversation
                    {...shared}
                    turn={about}
                    state={{ status: 'asking' }}
                    aside={leaveLink}
                    submit={{
                        label: t('meeting.revision.submit'),
                        onSubmit: () => requests.confirm.mutate(revision.id),
                    }}
                    error={<AnswerError error={requests.confirm.error ?? requests.leave.error} />}
                >
                    <RevisionAnswer
                        revision={revision}
                        topic={topic}
                        goal={meeting.goal.text}
                        current={meeting.topics.find(({ current }) => current)?.label}
                        line={meeting.line}
                        disabled={pending}
                        onChooseAgain={(value) => revise(revision.turnId, value)}
                    />
                </Conversation>
            );
        }
        if (turn) {
            return asking(turn, {
                id: String(turn.id),
                from: suggestedAnswer(turn),
                send: (body) => requests.answer.mutate({ turn: turn.id, body }),
                request: requests.answer,
            });
        }

        return (
            <Conversation
                {...shared}
                turn={{ id: `round-${meeting.round}`, speech: '', question: '' }}
                state={
                    meeting.status === 'failed'
                        ? {
                              ...failed(
                                  meeting.failure,
                                  () => requests.retry.mutate(undefined),
                                  requests.retry.isPending,
                              ),
                              sent: meeting.sent ?? undefined,
                          }
                        : { status: 'thinking', speech, sent: meeting.sent ?? undefined }
                }
                error={<AnswerError error={requests.retry.error} />}
            />
        );
    };

    const shown = !changing && revision?.status === 'ready' && revision.line ? revision : null;
    const plan = {
        facts: shown?.facts ?? meeting.facts,
        line: shown?.line ?? meeting.line,
        asking: late?.kind ?? turn?.kind,
        before: shown ? { facts: meeting.facts, line: meeting.line } : undefined,
    };
    const fixed = meeting.status !== 'asking' || pending;

    return (
        <div className="meeting">
            <MeetingBar
                appName={appName}
                // Once the questions are over, what changes is the plan.
                topics={meeting.planning ? [] : meeting.topics}
                revising={changing?.turn ?? revision?.turnId ?? null}
                disabled={fixed}
                onRevise={(id) => revise(id)}
            />
            {!connected && (
                <p role="status" className="meeting-offline">
                    {t('meeting.offline')}
                </p>
            )}
            {proposal && !late ? (
                <Suspense fallback={<main aria-busy className="proposal" />}>
                    <ProposalScreen
                        meetingId={meeting.id}
                        plan={proposal}
                        maestro={maestro}
                        accent={accent}
                        dictation={voice}
                        requests={requests}
                        follows={!openedPlanned}
                    />
                </Suspense>
            ) : (
                <>
                    <main className="meeting-main">{conversation()}</main>
                    {phone ? (
                        <Suspense fallback={<div aria-hidden className="plan-tab" />}>
                            <PlanSheet
                                {...plan}
                                disabled={fixed}
                                onRevise={meeting.planning ? undefined : (id) => revise(id)}
                            />
                        </Suspense>
                    ) : (
                        <PlanStrip {...plan} />
                    )}
                </>
            )}
            {correcting && (
                <Suspense>
                    <StagesDialog
                        stages={meeting.stages}
                        estimate={late ? requests.correct : requests.estimate}
                        onClose={() => {
                            requests.estimate.reset();
                            requests.correct.reset();
                            setCorrecting(false);
                        }}
                    />
                </Suspense>
            )}
        </div>
    );
}
