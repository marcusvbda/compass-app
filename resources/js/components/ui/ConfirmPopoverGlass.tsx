import { useRef, useState } from 'react';
import {
    GlassPopover,
    GlassPopoverContent,
    GlassPopoverDescription,
    GlassPopoverTitle,
} from '@/components/liquid-glass/glass-popover';
import { RequestError } from '@/components/form/RequestError';
import { Button } from '@/components/ui/Button';
import { Anchor } from '@/components/ui/GlassAnchor';
import { PopoverTrigger } from '@ui-sdk/react/popover';
import type { ConfirmPopoverProps } from '@/components/ui/ConfirmPopover';

/** `ConfirmPopover` once its glass has arrived. */
export function ConfirmPopoverGlass({
    trigger,
    title,
    description,
    confirmLabel,
    cancelLabel,
    tone = 'default',
    upwards = false,
    pending,
    error,
    onConfirm,
    onOpen,
    defaultOpen,
}: ConfirmPopoverProps & { defaultOpen: boolean }) {
    const [open, setOpen] = useState(defaultOpen);
    const cancel = useRef<HTMLButtonElement>(null);

    const change = (next: boolean, details?: { cancel: () => void }) => {
        // It stays until the action is answered.
        if (!next && pending) {
            details?.cancel();

            return;
        }
        if (next) {
            onOpen?.();
        }
        setOpen(next);
    };

    const confirm = () =>
        void onConfirm().then(
            () => setOpen(false),
            // The mutation holds the failure, which is shown here.
            () => undefined,
        );

    return (
        <GlassPopover tempo="quick" open={open} onOpenChange={change}>
            <PopoverTrigger render={<Anchor trigger={trigger} />} />
            <GlassPopoverContent
                over={upwards ? 'edge' : 'center'}
                side={upwards ? 'top' : undefined}
                initialFocus={() => cancel.current}
                collisionPadding={12}
                className="z-50 w-80 text-light!"
            >
                <GlassPopoverTitle>{title}</GlassPopoverTitle>
                <GlassPopoverDescription>{description}</GlassPopoverDescription>
                <RequestError error={error} />
                <div className="flex justify-end gap-2.5">
                    <Button ref={cancel} variant="secondary" disabled={pending} onClick={() => change(false)}>
                        {cancelLabel}
                    </Button>
                    <Button variant={tone === 'danger' ? 'danger' : 'primary'} loading={pending} onClick={confirm}>
                        {confirmLabel}
                    </Button>
                </div>
            </GlassPopoverContent>
        </GlassPopover>
    );
}
