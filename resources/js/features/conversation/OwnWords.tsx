import { Mic, Square } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';
import type { Dictation } from '@/features/dictation/dictation';

/** The same limit as the server's. */
export const maxAnswer = 2000;

function clock(seconds: number) {
    return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
}

function Listening({ dictation }: { dictation: Dictation }) {
    const { t } = useTranslation();
    const waiting = dictation.status !== 'recording';

    return (
        <div className="talk-listening">
            <p role="status">
                {t(dictation.status === 'transcribing' ? 'dictation.transcribing' : 'dictation.listening')}
            </p>
            <div className="talk-recorder">
                <div aria-hidden className="talk-wave">
                    {dictation.levels.map((level, index) => (
                        // A place in the wave, and not a value that moves along it.
                        <i key={index} style={{ transform: `scaleY(${Math.max(0.08, level)})` }} />
                    ))}
                </div>
                <span className="talk-clock">{clock(dictation.seconds)}</span>
                <Button
                    size="icon"
                    className="talk-stop"
                    aria-label={t('dictation.stop')}
                    disabled={waiting}
                    onClick={dictation.stop}
                >
                    {waiting ? <Spinner /> : <Square aria-hidden fill="currentColor" />}
                </Button>
            </div>
        </div>
    );
}

interface OwnWordsProps {
    label: string;
    text: string;
    onText: (text: string, spoken: boolean) => void;
    disabled: boolean;
    dictation?: Dictation;
}

/** An answer in the person's own words, typed or spoken. */
export function OwnWords({ label, text, onText, disabled, dictation }: OwnWordsProps) {
    const { t } = useTranslation();
    const listening = dictation !== undefined && dictation.status !== 'idle';

    return (
        <div className="talk-words">
            <div className="talk-words-box" data-listening={listening || undefined}>
                {listening ? (
                    <Listening dictation={dictation} />
                ) : (
                    <>
                        <textarea
                            aria-label={label}
                            placeholder={t('conversation.placeholder')}
                            value={text}
                            maxLength={maxAnswer}
                            disabled={disabled}
                            onChange={(event) => onText(event.target.value, false)}
                        />
                        {dictation && (
                            <Button
                                variant="ghost"
                                size="icon"
                                className="talk-mic"
                                aria-label={t('ask.voice')}
                                disabled={disabled}
                                onClick={() =>
                                    dictation.start((said) =>
                                        onText([text.trim(), said].filter(Boolean).join(' '), true),
                                    )
                                }
                            >
                                <Mic aria-hidden />
                            </Button>
                        )}
                    </>
                )}
            </div>
            {dictation?.failure ? (
                <p role="alert" className="talk-hint" data-failure>
                    {t(`dictation.failure.${dictation.failure}`)}
                </p>
            ) : (
                dictation && <p className="talk-hint">{t('dictation.hint')}</p>
            )}
        </div>
    );
}
