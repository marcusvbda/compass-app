import { router } from '@inertiajs/react';
import { useMutation } from '@tanstack/react-query';
import { type SyntheticEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type * as z from 'zod/mini';
import { formErrors } from '@/features/onboarding/requests';
import { type ApiError, send } from '@/lib/http';
import { notify } from '@/lib/notify';
import { useValidatedForm } from '@/lib/useValidatedForm';

interface Target<Values, Parsed> {
    url: string;
    /** The request's body, under the server's names. */
    body: (values: Parsed) => object;
    /** The form's name of each of the server's fields. */
    names: Readonly<Record<string, string>>;
    /** What the form holds once saved, for what is sent but not kept, such as a new file. */
    settle?: (values: Values) => Values;
}

/** Reloads the page's props, and resolves when they are here. */
export const reload = (only?: string[]) =>
    new Promise<void>((resolve) => router.reload({ only, onFinish: () => resolve() }));

/** A form that changes something saved: it knows whether it differs from what was. */
export function useSettingsForm<Values extends Record<string, unknown>, Parsed>(
    schema: z.ZodMiniType<Parsed, Values>,
    initial: Values,
    { url, body, names, settle }: Target<Values, Parsed>,
) {
    const { t } = useTranslation();
    const form = useValidatedForm(schema, initial);
    const [saved, setSaved] = useState(initial);
    const save = useMutation<void, ApiError, { sent: object; values: Values }>({
        mutationFn: ({ sent }) => send(url, sent, 'PUT'),
        onSuccess: async (_, { values }) => {
            const kept = settle ? settle(values) : values;
            setSaved(kept);
            // The workspace's name, color, and logo are shared by every page.
            await reload();
            for (const field of Object.keys(kept) as (keyof Values & string)[]) {
                if (kept[field] !== values[field]) {
                    form.set(field, kept[field]);
                }
            }
            void notify.success(t('settings.saved'));
        },
        onError: ({ failure }) => {
            if (failure.kind === 'validation') {
                form.fail(formErrors(failure.fields, names));
            }
        },
    });

    const set = <Field extends keyof Values & string>(field: Field, value: Values[Field]) => {
        save.reset();
        form.set(field, value);
    };

    const submit = (event: SyntheticEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (!save.isPending && form.validate(event.currentTarget)) {
            save.mutate({ sent: body(schema.parse(form.values)), values: form.values });
        }
    };

    return { ...form, set, submit, save, dirty: JSON.stringify(form.values) !== JSON.stringify(saved) };
}
