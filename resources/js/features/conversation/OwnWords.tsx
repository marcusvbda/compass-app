import { Mic } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { maxAnswer } from '@/features/conversation/words';
import type { Dictation } from '@/features/dictation/dictation';
import { Recorder } from '@/features/dictation/Recorder';

function Listening({ dictation }: { dictation: Dictation }) {
    const { t } = useTranslation();

    return (
        <div className="talk-listening">
            <p role="status">
                {t(dictation.status === 'transcribing' ? 'dictation.transcribing' : 'dictation.listening')}
            </p>
            <Recorder dictation={dictation} />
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
