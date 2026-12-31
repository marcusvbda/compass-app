import { usePicture } from '@/components/picture/usePicture';
import type { WorkspaceValues } from '@/features/onboarding/schemas';

/** The fields of the workspace's form that are typed or picked. */
export type WorkspaceField = 'name' | 'color' | 'about' | 'logoColor';

/**
 * The workspace's logo in its form. Until another color is picked for it, the
 * logo takes the workspace's, and follows it.
 */
export function useWorkspaceLogo(
    values: WorkspaceValues,
    saved: string | null,
    set: <Field extends keyof WorkspaceValues>(field: Field, value: WorkspaceValues[Field]) => void,
) {
    const picture = usePicture(saved, values.logo, values.logoColor ?? values.color, (logo) => set('logo', logo));

    const change = (field: WorkspaceField, value: string) => {
        if (field === 'logoColor') {
            set('logoColor', value === values.color ? null : value);
            picture.repaint(value);

            return;
        }
        set(field, value);
        if (field === 'color' && values.logoColor === null) {
            picture.repaint(value);
        }
    };

    return { picture, change };
}
