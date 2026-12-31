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
                'absolute -top-3 -right-3 z-10 grid size-6 cursor-pointer place-items-center rounded-full bg-remove text-white shadow-md shadow-shade/40',
                // A target of 44px around the 24px that are seen.
                "before:absolute before:-inset-2.5 before:rounded-full before:content-['']",
                className,
            )}
        >
            {underlay}
            <X aria-hidden className="relative size-3.5 stroke-[2.5]" />
        </button>
    );
}
