import { ArrowUp, Mic } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/Button';
import type { HomeRole } from '@/features/home/briefing';
import { useMediaQuery } from '@/lib/useMediaQuery';
import { useUnfinished } from '@/lib/useUnfinished';

/** Where the person talks to the maestro. What they typed stays, since it is not sent yet. */
export function AskField({ role, maestroName }: { role: HomeRole; maestroName: string }) {
    const { t } = useTranslation();
    const unfinished = useUnfinished();
    const phone = useMediaQuery('(max-width: 767px)');
    const label = t(`home.ask.${role}.label`, { maestro: maestroName });

    return (
        <form
            className="home-ask"
            onSubmit={(event) => {
                event.preventDefault();
                unfinished('home-send-message');
            }}
        >
            <input
                type="text"
                aria-label={label}
                placeholder={phone ? t(`home.ask.${role}.short`) : label}
                autoComplete="off"
                enterKeyHint="send"
            />
            <Button
                variant="ghost"
                size="icon"
                aria-label={t('home.ask.voice')}
                onClick={() => unfinished('home-voice-message')}
            >
                <Mic aria-hidden />
            </Button>
            <Button type="submit" size="icon" aria-label={t('home.ask.send')} className="home-ask-send">
                <ArrowUp aria-hidden strokeWidth={2.5} />
            </Button>
        </form>
    );
}
