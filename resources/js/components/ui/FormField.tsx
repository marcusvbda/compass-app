import { type ReactNode, useId } from 'react';
import { FieldContext } from '@/components/ui/fieldContext';
import { cn } from '@/lib/cn';

interface FormFieldProps {
    label: ReactNode;
    hint?: ReactNode;
    error?: ReactNode;
    className?: string;
    /** One control that reads `useFieldControl`, such as `Input`. */
    children: ReactNode;
}

export function FormField({ label, hint, error, className, children }: FormFieldProps) {
    const id = useId();
    const hintId = hint ? `${id}-hint` : undefined;
    const errorId = error ? `${id}-error` : undefined;
    const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;

    return (
        <div className={cn('ui-field mt-5', className)}>
            <label htmlFor={id} className="ui-field-label mb-2 block text-sm">
                {label}
            </label>
            <FieldContext value={{ id, describedBy, invalid: Boolean(error) }}>{children}</FieldContext>
            {hint && (
                <p id={hintId} className="mt-1.5 text-xs text-muted">
                    {hint}
                </p>
            )}
            {error && (
                <p
                    id={errorId}
                    role="alert"
                    className="ui-field-error mt-1.5 text-[0.8125rem] leading-snug text-danger"
                >
                    {error}
                </p>
            )}
        </div>
    );
}
