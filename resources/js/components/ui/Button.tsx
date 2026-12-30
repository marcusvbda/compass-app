import type { ComponentProps, ReactNode } from 'react';
import { Spinner } from '@/components/ui/Spinner';
import { cn } from '@/lib/cn';

const variants = {
    primary:
        'border-brand bg-linear-to-b from-brand-strong to-brand-strong text-on-brand shadow-[0_0_1.5rem_color-mix(in_srgb,var(--color-brand-strong)_38%,transparent)] hover:brightness-110 active:brightness-95 focus-visible:outline-light',
    secondary: 'border-control-border bg-panel text-text hover:border-control-border-hover',
    ghost: 'border-transparent bg-transparent text-muted hover:text-light',
};

const sizes = {
    md: 'min-h-11 px-4 text-sm',
    lg: 'min-h-12 px-6 text-base',
    icon: 'size-11',
};

type ButtonProps = Omit<ComponentProps<'button'>, 'aria-label'> & {
    variant?: keyof typeof variants;
    /** Shows a spinner, blocks clicks, and keeps the button's width. */
    loading?: boolean;
    /** An icon at the right edge, outside the centered label. */
    trailingIcon?: ReactNode;
} & ({ size: 'icon'; 'aria-label': string } | { size?: 'md' | 'lg'; 'aria-label'?: string });

export function Button({
    variant = 'primary',
    size = 'md',
    loading = false,
    disabled = false,
    trailingIcon,
    className,
    children,
    type = 'button',
    ...props
}: ButtonProps) {
    return (
        <button
            {...props}
            type={type}
            disabled={disabled || loading}
            aria-busy={loading || undefined}
            className={cn(
                'ui-button relative inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border font-medium transition-[filter,border-color,color] disabled:cursor-default',
                variants[variant],
                sizes[size],
                !loading && 'disabled:opacity-55',
                className,
            )}
        >
            {/* Stays in place while loading so that the width and the accessible name do not change. */}
            <span className={cn('inline-flex items-center gap-2', loading && 'opacity-0')}>{children}</span>
            {trailingIcon && (
                <span aria-hidden className={cn('ui-button-trailing absolute right-5', loading && 'opacity-0')}>
                    {trailingIcon}
                </span>
            )}
            {loading && <Spinner className="absolute inset-0 items-center justify-center" />}
        </button>
    );
}
