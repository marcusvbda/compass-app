import { lazy, type ReactElement, Suspense } from 'react';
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
    return (
        <Suspense fallback={props.trigger}>
            <Glass {...props} />
        </Suspense>
    );
}
