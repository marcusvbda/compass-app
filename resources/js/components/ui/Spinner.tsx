import { LoaderCircle } from 'lucide-react';
import { cn } from '@/lib/cn';

interface SpinnerProps {
    /** Announced when the spinner stands alone. Leave empty inside a button. */
    label?: string;
    className?: string;
}

export function Spinner({ label, className }: SpinnerProps) {
    return (
        <span
            role={label ? 'status' : undefined}
            aria-label={label}
            aria-hidden={label ? undefined : true}
            className={cn('inline-flex', className)}
        >
            <LoaderCircle aria-hidden className="size-5 animate-spin motion-reduce:animate-none" />
        </span>
    );
}
