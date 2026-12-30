import { createContext, use } from 'react';

export interface FieldControl {
    id: string;
    describedBy: string | undefined;
    invalid: boolean;
}

export const FieldContext = createContext<FieldControl | null>(null);

/** The attributes that tie a control to the label and messages of its field. */
export function useFieldControl() {
    const field = use(FieldContext);

    if (!field) {
        return {};
    }

    return {
        id: field.id,
        'aria-describedby': field.describedBy,
        'aria-invalid': field.invalid || undefined,
    };
}
