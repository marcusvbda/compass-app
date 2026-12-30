import { X } from 'lucide-react';
import { Dialog as DialogPrimitive } from 'radix-ui';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

interface DialogProps {
    open: boolean;
    /** Called by Escape, the close button, and a click outside. */
    onClose: () => void;
    title: ReactNode;
    description: ReactNode;
    closeLabel: string;
    /** The actions, the main one last. */
    footer: ReactNode;
    className?: string;
    children?: ReactNode;
}

export function Dialog({ open, onClose, title, description, closeLabel, footer, className, children }: DialogProps) {
    return (
        <DialogPrimitive.Root open={open} onOpenChange={(next) => !next && onClose()}>
            <DialogPrimitive.Portal>
                <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-shade/70 backdrop-blur-sm" />
                <DialogPrimitive.Content
                    className={cn(
                        // The box itself takes the focus after a click inside it, which needs no ring.
                        'ui-dialog fixed top-1/2 left-1/2 z-50 flex outline-none max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 flex-col rounded-2xl border border-control-border/60 bg-linear-to-br from-panel-raised to-panel shadow-2xl shadow-shade/55',
                        className,
                    )}
                >
                    <div className="flex items-start justify-between gap-4 p-6 pb-0">
                        <div>
                            <DialogPrimitive.Title className="text-xl font-medium text-balance">
                                {title}
                            </DialogPrimitive.Title>
                            <DialogPrimitive.Description className="mt-2 text-sm text-muted">
                                {description}
                            </DialogPrimitive.Description>
                        </div>
                        <DialogPrimitive.Close
                            aria-label={closeLabel}
                            className="-mt-2 -mr-2 grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg text-muted hover:text-light"
                        >
                            <X aria-hidden className="size-5" />
                        </DialogPrimitive.Close>
                    </div>
                    {children && <div className="overflow-y-auto px-6 pt-5">{children}</div>}
                    <div className="flex flex-wrap justify-end gap-3 p-6">{footer}</div>
                </DialogPrimitive.Content>
            </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
    );
}
