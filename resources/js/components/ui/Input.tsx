import type { ComponentProps } from 'react';
import { useFieldControl } from '@/components/ui/fieldContext';
import { cn } from '@/lib/cn';

export function Input({ className, ...props }: ComponentProps<'input'>) {
    const field = useFieldControl();

    return (
        <input
            {...field}
            {...props}
            className={cn(
                'ui-input h-12 w-full rounded-xl border border-control-border bg-field px-4 text-base text-text outline-none transition-[border-color,box-shadow,background-color] placeholder:text-placeholder hover:border-control-border-hover focus:border-brand focus:bg-field-focus focus:shadow-[0_0_0_1px_var(--color-brand),0_0_0_4px_color-mix(in_srgb,var(--color-brand-strong)_16%,transparent),0_0_1.25rem_color-mix(in_srgb,var(--color-brand-strong)_42%,transparent)] focus-visible:outline-none disabled:opacity-55 aria-invalid:border-danger autofill:shadow-[inset_0_0_0_100px_var(--color-field)] autofill:[-webkit-text-fill-color:var(--color-text)]',
                className,
            )}
        />
    );
}
