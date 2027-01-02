import { Mic } from 'lucide-react';
import { lazy, type ReactNode, Suspense, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { OwnWords } from '@/features/conversation/OwnWords';
import type { ConversationState, ConversationTurn, SentAnswer } from '@/features/conversation/turn';
import { wordsSchema } from '@/features/conversation/words';
import type { Dictation } from '@/features/dictation/dictation';
import type { MaestroAppearance } from '@/features/maestro/savedMaestro';

const StandingMaestro = lazy(() =>
    import('@/features/maestro/StandingMaestro').then((loaded) => ({ default: loaded.StandingMaestro })),
);

const moods = { asking: 'attentive', thinking: 'pensive', failed: 'downcast' } as const;

/** Gives the question the focus that the previous answer's button took with it. */
function useFocusOnArrival(turn: ConversationTurn['id'], asking: boolean) {
    const question = useRef<HTMLHeadingElement>(null);
    const arrived = useRef(turn);

    useEffect(() => {
        if (asking && arrived.current !== turn) {
            arrived.current = turn;
            if (!document.activeElement || document.activeElement === document.body) {
                question.current?.focus({ preventScroll: true });
            }
        }
    }, [asking, turn]);

    return question;
}

function Sent({ text, spoken }: SentAnswer) {
    const { t } = useTranslation();

    return (
        <p className="talk-sent">
            {spoken && <Mic aria-hidden />}
            <span className="sr-only">{t('conversation.sent')} </span>
            {text}
        </p>
    );
}

interface ConversationProps {
    maestro: MaestroAppearance;
    /** The workspace's color. */
    accent: string;
    turn: ConversationTurn;
    state: ConversationState;
    /** Where the person answers: what the turn asks for decides the control. Its value belongs to who renders this. */
    children?: ReactNode;
    /** What the maestro answered to, when it changed the subject. Above the control. */
    sent?: SentAnswer;
    /** The button that sends the control's answer. Without it, the control sends by itself. */
    submit?: { label: string; onSubmit: () => void; disabled?: boolean };
    /** Another way out, at the end of the answer, such as leaving everything as it was. */
    aside?: ReactNode;
    /** The button sends across the whole answer, with the other ways out under it. */
    closing?: boolean;
    /** What the way to the person's own words says. */
    otherAnswer?: string;
    /** What the button says while they write. */
    wordsSubmit?: string;
    /** Receives an answer in the person's own words. Without it, there is no "another answer". */
    onOwnWords?: (answer: SentAnswer) => void;
    /** The turn has no control of its own: the person writes. */
    openOnly?: boolean;
    /** Without it, there is no microphone. */
    dictation?: Dictation;
    /** An answer is on its way to the server. */
    sending?: boolean;
    /** Why the last answer was not taken. It is still in its place. */
    error?: ReactNode;
}

/**
 * The maestro asks one thing, and the person answers. It knows nothing of what
 * they talk about.
 */
export function Conversation({
    maestro,
    accent,
    turn,
    state,
    children,
    sent,
    submit,
    aside,
    closing = false,
    otherAnswer,
    wordsSubmit,
    onOwnWords,
    openOnly = false,
    dictation,
    sending = false,
    error,
}: ConversationProps) {
    const { t } = useTranslation();
    const [words, setWords] = useState({ turn: turn.id, open: false, text: '', spoken: false });
    const asking = state.status === 'asking';
    const question = useFocusOnArrival(turn.id, asking);

    const current = words.turn === turn.id ? words : { turn: turn.id, open: false, text: '', spoken: false };
    const inOwnWords = Boolean(onOwnWords) && (openOnly || current.open);
    const written = current.text.trim();
    const busy = sending || (dictation !== undefined && dictation.status !== 'idle');
    const spokenQuestion = (inOwnWords && !openOnly && turn.openQuestion) || turn.question;
    const spokenSpeech = inOwnWords && !openOnly ? t('conversation.goAhead') : turn.speech;

    return (
        <section
            className="talk"
            data-status={state.status}
            data-closing={(closing && asking && !inOwnWords) || undefined}
            aria-busy={state.status === 'thinking'}
        >
            <div className="talk-maestro">
                <div className="talk-bubble">
                    <p className="talk-name">{maestro.name}</p>
                    {state.status === 'thinking' ? (
                        // Read once it is whole, and not as it arrives.
                        <p aria-hidden className="talk-speech">
                            {state.speech}
                            <span className="talk-dots">
                                <i />
                                <i />
                                <i />
                            </span>
                        </p>
                    ) : (
                        <>
                            <p className="talk-speech">{spokenSpeech}</p>
                            <h1 ref={question} tabIndex={-1} className="talk-question">
                                {spokenQuestion}
                            </h1>
                        </>
                    )}
                    <p role="status" className="sr-only">
                        {state.status === 'thinking'
                            ? t('conversation.thinking', { maestro: maestro.name })
                            : `${turn.speech} ${turn.question}`}
                    </p>
                </div>
                <div aria-hidden className="maestro-stage talk-stage">
                    <Suspense>
                        <StandingMaestro maestro={maestro} accent={accent} mood={moods[state.status]} />
                    </Suspense>
                </div>
            </div>

            {asking ? (
                <form
                    className="talk-answer"
                    onSubmit={(event) => {
                        event.preventDefault();
                        if (busy) {
                            return;
                        }
                        if (inOwnWords) {
                            const words = wordsSchema.safeParse(current.text);
                            if (words.success) {
                                onOwnWords?.({ text: words.data, spoken: current.spoken });
                            }
                        } else if (!submit?.disabled) {
                            submit?.onSubmit();
                        }
                    }}
                >
                    <div className="talk-slot">
                        {sent && !inOwnWords && <Sent {...sent} />}
                        {inOwnWords ? (
                            <OwnWords
                                label={spokenQuestion}
                                text={current.text}
                                disabled={sending}
                                dictation={dictation}
                                onText={(text, spoken) =>
                                    setWords({
                                        turn: turn.id,
                                        open: true,
                                        text,
                                        spoken: text.trim() !== '' && (spoken || current.spoken),
                                    })
                                }
                            />
                        ) : (
                            children
                        )}
                        {error}
                    </div>
                    <div className="talk-foot">
                        {aside}
                        {onOwnWords && !openOnly && (
                            <button
                                type="button"
                                className="talk-link"
                                disabled={busy}
                                onClick={() => setWords({ ...current, open: !current.open })}
                            >
                                {inOwnWords
                                    ? t('conversation.backToOptions')
                                    : (otherAnswer ?? t('conversation.otherAnswer'))}
                            </button>
                        )}
                        {(submit || inOwnWords) && (
                            <Button
                                type="submit"
                                size="lg"
                                className="talk-submit"
                                loading={sending}
                                disabled={inOwnWords ? busy || !written : busy || submit?.disabled}
                            >
                                {inOwnWords ? (wordsSubmit ?? t('conversation.answer')) : submit?.label}
                            </Button>
                        )}
                    </div>
                </form>
            ) : (
                <div className="talk-answer">
                    <div className="talk-slot">
                        {state.sent && <Sent {...state.sent} />}
                        {state.status === 'failed' ? (
                            <Alert variant="error">
                                <p>{state.message}</p>
                                {state.onRetry && (
                                    <Button
                                        variant="secondary"
                                        className="mt-3"
                                        loading={state.retrying}
                                        onClick={state.onRetry}
                                    >
                                        {t('conversation.retry')}
                                    </Button>
                                )}
                            </Alert>
                        ) : (
                            <div aria-hidden className="talk-waiting">
                                <i />
                                <i />
                                <i />
                            </div>
                        )}
                        {error}
                    </div>
                    {aside && <div className="talk-foot">{aside}</div>}
                </div>
            )}
        </section>
    );
}
