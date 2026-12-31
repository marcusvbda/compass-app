import { ArrowUp, Mic } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import { useMediaQuery } from '@/lib/useMediaQuery';

interface AskFieldProps {
    label: string;
    placeholder: string;
    /** A phone has room for less. */
    shortPlaceholder: string;
    /** Receives what was typed, which may be nothing. */
    onSend: (text: string) => void;
    onVoice: () => void;
    /** On each change of the text. */
    onType?: () => void;
}

/** Where the person says something in their own words, typed or spoken. The text is never cleared here. */
export function AskField({ label, placeholder, shortPlaceholder, onSend, onVoice, onType }: AskFieldProps) {
    const { t } = useTranslation();
    const phone = useMediaQuery('(max-width: 767px)');

    return (
        <form
            className="ask-field"
            onSubmit={(event) => {
                event.preventDefault();
                onSend((event.currentTarget.elements.namedItem('message') as HTMLInputElement).value);
            }}
        >
            <input
                type="text"
                name="message"
                aria-label={label}
                placeholder={phone ? shortPlaceholder : placeholder}
                autoComplete="off"
                enterKeyHint="send"
                onChange={onType}
            />
            <Button variant="ghost" size="icon" aria-label={t('ask.voice')} onClick={onVoice}>
                <Mic aria-hidden />
            </Button>
            <Button type="submit" size="icon" aria-label={t('ask.send')} className="ask-field-send">
                <ArrowUp aria-hidden strokeWidth={2.5} />
            </Button>
        </form>
    );
}
