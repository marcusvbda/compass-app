import { cloneElement, type ReactElement, type ReactNode, use } from 'react';
import { GlassPopupAnchor, GlassPopupContext } from '@/components/liquid-glass/glass-popup';

/** What a button must take to open a popup: it draws `underlay` as its first direct child. */
export interface AnchorProps {
    underlay?: ReactNode;
    'data-glass-host'?: string;
}

/** A trigger with the popup's glass under it, taking whatever the popup gives its button. */
export function Anchor({ trigger, ...props }: { trigger: ReactElement<AnchorProps> }) {
    const popup = use(GlassPopupContext);

    return cloneElement(trigger, {
        ...props,
        'data-glass-host': '',
        underlay: popup && <GlassPopupAnchor popup={popup} />,
    });
}
