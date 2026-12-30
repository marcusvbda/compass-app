import type { ComponentProps } from 'react';
import { controlStyles } from '@/components/ui/controlStyles';
import { useFieldControl } from '@/components/ui/fieldContext';
import { cn } from '@/lib/cn';

export function Input({ className, ...props }: ComponentProps<'input'>) {
    const field = useFieldControl();

    return (
        <input
            {...field}
            {...props}
            className={cn(
                'ui-input h-12',
                controlStyles,
                'autofill:shadow-[inset_0_0_0_100px_var(--color-field)] autofill:[-webkit-text-fill-color:var(--color-text)]',
                className,
            )}
        />
    );
}
