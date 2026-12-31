import { cn } from '@/lib/cn';

const variants = {
    primary:
        'border-brand bg-linear-to-b from-brand-strong to-brand-strong text-on-brand shadow-[0_0_1.5rem_color-mix(in_srgb,var(--color-brand-strong)_38%,transparent)] hover:brightness-110 active:brightness-95 focus-visible:outline-light',
    secondary: 'border-control-border bg-panel text-text hover:border-control-border-hover',
    ghost: 'border-transparent bg-transparent text-muted hover:text-light',
    danger: 'border-remove bg-remove text-white hover:brightness-110 active:brightness-95 focus-visible:outline-light',
};

const sizes = {
    md: 'min-h-11 px-4 text-sm',
    lg: 'min-h-12 px-6 text-base',
    icon: 'size-11',
};

export type ButtonVariant = keyof typeof variants;
export type ButtonSize = keyof typeof sizes;

/** The look shared by `Button` and `ButtonLink`. */
export function buttonStyles(variant: ButtonVariant, size: ButtonSize) {
    return cn(
        'ui-button relative inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border font-medium transition-[filter,border-color,color] disabled:cursor-default',
        variants[variant],
        sizes[size],
    );
}
