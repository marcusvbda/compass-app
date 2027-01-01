import type { ComponentProps } from 'react';
import { controlStyles, lockedStyles } from '@/components/ui/controlStyles';
import { useFieldControl } from '@/components/ui/fieldContext';
import { cn } from '@/lib/cn';

interface InputProps extends ComponentProps<'input'> {
    /** Only shown: nobody edits it here. */
    locked?: boolean;
}

export function Input({ className, locked, readOnly, ...props }: InputProps) {
    const field = useFieldControl();

    return (
        <input
            {...field}
            {...props}
            readOnly={locked || readOnly}
            className={cn(
                'ui-input h-12',
                controlStyles,
                'autofill:shadow-[inset_0_0_0_100px_var(--color-field)] autofill:[-webkit-text-fill-color:var(--color-text)]',
                locked && lockedStyles,
                className,
            )}
        />
    );
}
