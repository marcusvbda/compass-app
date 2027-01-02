import { Ellipsis } from 'lucide-react';
import { type ComponentProps, type ReactElement, type ReactNode, Suspense, useState } from 'react';
import { Button } from '@/components/ui/Button';
import type { AnchorProps } from '@/components/ui/GlassAnchor';

interface MoreButtonProps {
    label: string;
    className?: string;
    /** The menu, loaded on demand and already open, which takes the button as its own. */
    menu: (trigger: ReactElement<AnchorProps>) => ReactNode;
}

/**
 * The three dots that open a menu. The menu's glass is heavy and a screen may have
 * many of these, so each comes with its first press.
 */
export function MoreButton({ label, className, menu }: MoreButtonProps) {
    const [asked, setAsked] = useState(false);
    const button = (more?: Pick<ComponentProps<'button'>, 'onClick'>) => (
        <Button variant="ghost" size="icon" aria-label={label} className={className} {...more}>
            <Ellipsis aria-hidden />
        </Button>
    );

    return asked ? (
        <Suspense fallback={button()}>{menu(button())}</Suspense>
    ) : (
        button({ onClick: () => setAsked(true) })
    );
}
