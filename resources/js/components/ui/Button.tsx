import type { ComponentProps, ReactNode } from 'react';
import { type ButtonVariant, buttonStyles } from '@/components/ui/buttonStyles';
import { Spinner } from '@/components/ui/Spinner';
import { cn } from '@/lib/cn';

type ButtonProps = Omit<ComponentProps<'button'>, 'aria-label'> & {
    variant?: ButtonVariant;
    /** Shows a spinner, blocks clicks, and keeps the button's width. */
    loading?: boolean;
    /** An icon at the right edge, outside the centered label. */
    trailingIcon?: ReactNode;
    /** Drawn behind the label, as a direct child of the button: the glass of a popup that comes out of it. */
    underlay?: ReactNode;
} & ({ size: 'icon'; 'aria-label': string } | { size?: 'md' | 'lg'; 'aria-label'?: string });

export function Button({
    variant = 'primary',
    size = 'md',
    loading = false,
    disabled = false,
    trailingIcon,
    underlay,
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
            className={cn(buttonStyles(variant, size), !loading && 'disabled:opacity-55', className)}
        >
            {underlay}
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
