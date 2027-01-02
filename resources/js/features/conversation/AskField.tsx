import { ArrowUp, Mic } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { maxAnswer, wordsSchema } from '@/features/conversation/words';
import type { Dictation } from '@/features/dictation/dictation';
import { Recorder } from '@/features/dictation/Recorder';
import { useMediaQuery } from '@/lib/useMediaQuery';

interface AskFieldProps {
    label: string;
    placeholder: string;
    /** A phone has room for less. */
    shortPlaceholder: string;
    /** Receives what was typed, which is never blank. */
    onSend: (text: string) => void;
    /** Without it, there is no microphone. */
    dictation?: Dictation;
    /** On each change of the text. */
    onType?: () => void;
    sending?: boolean;
    /** Why the last text was not taken. It is still in its place. */
    error?: ReactNode;
}

/** Where the person says something in their own words, typed or spoken. The text is never cleared here. */
export function AskField({
    label,
    placeholder,
    shortPlaceholder,
    onSend,
    dictation,
    onType,
    sending = false,
    error,
}: AskFieldProps) {
    const { t } = useTranslation();
    const phone = useMediaQuery('(max-width: 767px)');
    const [text, setText] = useState('');
    const listening = dictation !== undefined && dictation.status !== 'idle';

    const write = (next: string) => {
        setText(next.slice(0, maxAnswer));
        onType?.();
    };

    return (
        <div className="ask">
            <form
                className="ask-field"
                aria-busy={sending || undefined}
                onSubmit={(event) => {
                    event.preventDefault();
                    const words = wordsSchema.safeParse(text);
                    if (words.success && !sending && !listening) {
                        onSend(words.data);
                    }
                }}
            >
                {listening ? (
                    <>
                        <p role="status" className="sr-only">
                            {t(dictation.status === 'transcribing' ? 'dictation.transcribing' : 'dictation.listening')}
                        </p>
                        <Recorder dictation={dictation} />
                    </>
                ) : (
                    <>
                        <input
                            type="text"
                            name="message"
                            aria-label={label}
                            placeholder={phone ? shortPlaceholder : placeholder}
                            autoComplete="off"
                            enterKeyHint="send"
                            maxLength={maxAnswer}
                            value={text}
                            readOnly={sending}
                            onChange={(event) => write(event.target.value)}
                        />
                        {dictation && (
                            <Button
                                variant="ghost"
                                size="icon"
                                aria-label={t('ask.voice')}
                                disabled={sending}
                                onClick={() =>
                                    dictation.start((said) => write([text.trim(), said].filter(Boolean).join(' ')))
                                }
                            >
                                <Mic aria-hidden />
                            </Button>
                        )}
                        <Button
                            type="submit"
                            size="icon"
                            aria-label={t('ask.send')}
                            className="ask-field-send"
                            loading={sending}
                        >
                            <ArrowUp aria-hidden strokeWidth={2.5} />
                        </Button>
                    </>
                )}
            </form>
            {dictation?.failure && (
                <p role="alert" className="ask-failure">
                    {t(`dictation.failure.${dictation.failure}`)}
                </p>
            )}
            {error}
        </div>
    );
}
