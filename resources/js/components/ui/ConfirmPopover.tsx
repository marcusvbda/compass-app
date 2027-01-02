import { cloneElement, type ComponentProps, lazy, type ReactElement, Suspense, useState } from 'react';
import type { AnchorProps } from '@/components/ui/GlassAnchor';
import type { ApiError } from '@/lib/http';

// The glass is heavy, so it comes after the page. The button is there meanwhile.
const Glass = lazy(() =>
    import('@/components/ui/ConfirmPopoverGlass').then((loaded) => ({ default: loaded.ConfirmPopoverGlass })),
);

export interface ConfirmPopoverProps {
    /** The button that asks. The popover comes out of it. */
    trigger: ReactElement<AnchorProps>;
    title: string;
    description: string;
    confirmLabel: string;
    cancelLabel: string;
    tone?: 'default' | 'danger';
    /** Grows up from the button instead of around it, for a button at the bottom of the screen. */
    upwards?: boolean;
    /** Of the mutation that `onConfirm` runs. */
    pending: boolean;
    error: ApiError | null;
    /** Closes the popover when it resolves, and keeps it open when it rejects. */
    onConfirm: () => Promise<unknown>;
    /** Runs as the popover opens, to forget the previous failure. */
    onOpen?: () => void;
}

/** A question about the button that was just pressed. Forms and warnings that no click asked for use `Dialog`. */
export function ConfirmPopover(props: ConfirmPopoverProps) {
    // A press that comes before the glass is kept, and asks once it arrives.
    const [asked, setAsked] = useState(false);
    const early = props.trigger as ReactElement<Pick<ComponentProps<'button'>, 'onClick'>>;

    return (
        <Suspense fallback={cloneElement(early, { onClick: () => setAsked(true) })}>
            <Glass {...props} defaultOpen={asked} />
        </Suspense>
    );
}
