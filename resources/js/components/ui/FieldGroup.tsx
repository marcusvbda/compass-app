import { type ReactNode, useId } from 'react';
import { cn } from '@/lib/cn';

interface FieldGroupProps {
    label: ReactNode;
    hint?: ReactNode;
    error?: ReactNode;
    className?: string;
    /** Several controls that answer one question, such as a set of choices. */
    children: (labelledBy: { 'aria-labelledby': string; 'aria-describedby': string | undefined }) => ReactNode;
}

/** A `FormField` for a question answered by more than one control. */
export function FieldGroup({ label, hint, error, className, children }: FieldGroupProps) {
    const id = useId();
    const hintId = hint ? `${id}-hint` : undefined;
    const errorId = error ? `${id}-error` : undefined;

    return (
        <div className={cn('ui-field mt-5', className)}>
            <span id={`${id}-label`} className="ui-field-label mb-2 block text-sm">
                {label}
            </span>
            {children({
                'aria-labelledby': `${id}-label`,
                'aria-describedby': [hintId, errorId].filter(Boolean).join(' ') || undefined,
            })}
            {hint && (
                <p id={hintId} className="mt-2 text-xs text-muted">
                    {hint}
                </p>
            )}
            {error && (
                <p id={errorId} role="alert" className="mt-1.5 text-[0.8125rem] leading-snug text-danger">
                    {error}
                </p>
            )}
        </div>
    );
}
