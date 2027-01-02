import { Square } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';
import type { Dictation } from '@/features/dictation/dictation';

function clock(seconds: number) {
    return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
}

/** What is being heard, for how long, and the button that ends it. */
export function Recorder({ dictation }: { dictation: Dictation }) {
    const { t } = useTranslation();
    const waiting = dictation.status !== 'recording';

    return (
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
    );
}
