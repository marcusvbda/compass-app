import type { ParseKeys } from 'i18next';
import { type SyntheticEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type * as z from 'zod/mini';
import type { ApiError } from '@/lib/http';

interface Submission<Values> {
    isPending: boolean;
    reset: () => void;
    mutate: (values: Values, options: { onError: (error: ApiError) => void }) => void;
}

// In the order of the form, not of the errors.
function focusFirst(form: HTMLFormElement, errors: Record<string, string>) {
    const fields = Array.from(form.elements) as HTMLInputElement[];

    fields.find((field) => field.name in errors)?.focus();
}

/**
 * The values and errors of one form. The schema's messages are translation
 * keys, and the server's are already translated; both end up on their field.
 */
export function useValidatedForm<Values extends Record<string, unknown>, Parsed>(
    schema: z.ZodMiniType<Parsed, Values>,
    initial: Values,
) {
    const { t } = useTranslation();
    const [values, setValues] = useState(initial);
    const [errors, setErrors] = useState<Partial<Record<string, string>>>({});

    const set = <Field extends keyof Values & string>(field: Field, value: Values[Field]) => {
        setValues((current) => ({ ...current, [field]: value }));
        setErrors((current) => ({ ...current, [field]: undefined }));
    };

    /** Drops every answer and error. */
    const reset = () => {
        setValues(initial);
        setErrors({});
    };

    const show = (form: HTMLFormElement, found: Record<string, string>) => {
        setErrors(found);
        focusFirst(form, found);
    };

    const check = () => {
        const result = schema.safeParse(values);
        const found: Record<string, string> = {};
        for (const issue of result.error?.issues ?? []) {
            found[String(issue.path[0])] ??= t(issue.message as ParseKeys) as string;
        }

        return { result, found };
    };

    /** Whether the whole form is valid. Shows each error and focuses the first. */
    const validate = (form: HTMLFormElement) => {
        const { result, found } = check();
        show(form, found);

        return result.success;
    };

    /** Shows the error of one field, as when the person leaves it. */
    const validateField = (field: keyof Values & string) => {
        const { found } = check();
        setErrors((current) => ({ ...current, [field]: found[field] }));
    };

    /** Shows errors found elsewhere, as by a server that was asked later. */
    const fail = (found: Record<string, string>) => setErrors(found);

    const submit = (mutation: Submission<Parsed>) => (event: SyntheticEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (mutation.isPending) {
            return;
        }

        const form = event.currentTarget;
        const { result, found } = check();
        // Drops the message of the previous attempt.
        mutation.reset();

        if (!result.success) {
            show(form, found);

            return;
        }

        setErrors({});
        mutation.mutate(result.data, {
            onError: ({ failure }) => {
                if (failure.kind === 'validation') {
                    show(form, failure.fields);
                }
            },
        });
    };

    return { values, errors, set, reset, fail, submit, validate, validateField };
}
