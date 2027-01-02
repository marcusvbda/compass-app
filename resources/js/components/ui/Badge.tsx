import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

const tones = {
    brand: 'border-brand/40 bg-brand/5 text-brand',
    neutral: 'border-control-border/70 text-text',
    success: 'border-success/50 text-success',
    danger: 'border-danger/50 text-danger',
    warning: 'border-warning/50 bg-warning/5 text-warning',
    stopped: 'border-stopped/60 bg-remove/15 text-stopped',
};

export type BadgeTone = keyof typeof tones;

interface BadgeProps {
    icon?: ReactNode;
    tone?: BadgeTone;
    className?: string;
    children: ReactNode;
}

/** A short word about someone or something: a role, a status. */
export function Badge({ icon, tone = 'brand', className, children }: BadgeProps) {
    return (
        <span
            className={cn(
                'inline-flex min-w-0 items-center gap-1.5 rounded-lg border px-2 py-1 text-xs [&_svg]:size-3.5 [&_svg]:shrink-0',
                tones[tone],
                className,
            )}
        >
            {icon}
            {children}
        </span>
    );
}
