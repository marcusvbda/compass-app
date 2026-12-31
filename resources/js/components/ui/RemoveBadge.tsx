import { X } from 'lucide-react';
import type { ComponentProps } from 'react';
import type { AnchorProps } from '@/components/ui/GlassAnchor';
import { cn } from '@/lib/cn';

type RemoveBadgeProps = Omit<ComponentProps<'button'>, 'aria-label' | 'children'> &
    AnchorProps & { 'aria-label': string };

/**
 * A small red mark at a corner of what it removes, half outside it. The parent is
 * positioned, and leaves room for the half that is out.
 */
export function RemoveBadge({ underlay, className, ...props }: RemoveBadgeProps) {
    return (
        <button
            type="button"
            {...props}
            className={cn(
                'absolute -top-3 -right-3 z-10 grid size-6 cursor-pointer place-items-center rounded-full text-white',
                // A target of 44px around the 24px that are seen. It grows inwards, never past
                // the mark: beyond it, a list that scrolls would also scroll sideways.
                "before:absolute before:-inset-y-2.5 before:right-0 before:-left-5 before:rounded-full before:content-['']",
                className,
            )}
        >
            {/* The glass takes what it is drawn in as the control, and colours the popup after
                it and what is behind it. So it has a bare layer of its own, and the red is a
                sibling: painted on the button, the whole popup would turn red. */}
            {underlay && (
                <span aria-hidden className="pointer-events-none absolute inset-0 rounded-full">
                    {underlay}
                </span>
            )}
            <span aria-hidden className="absolute inset-0 rounded-full bg-remove shadow-md shadow-shade/40" />
            <X aria-hidden className="relative size-3.5 stroke-[2.5]" />
        </button>
    );
}
