import type { ComponentProps } from 'react';
import { controlStyles } from '@/components/ui/controlStyles';
import { useFieldControl } from '@/components/ui/fieldContext';
import { cn } from '@/lib/cn';

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
    const field = useFieldControl();

    return (
        <textarea
            {...field}
            {...props}
            className={cn('ui-textarea min-h-24 resize-y py-3 leading-relaxed', controlStyles, className)}
        />
    );
}
