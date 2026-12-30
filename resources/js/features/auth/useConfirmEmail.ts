import { setLayoutProps } from '@inertiajs/react';
import { useMutation } from '@tanstack/react-query';
import { linkScene, type SceneName } from '@/features/auth/scenes';
import { type ApiError, send } from '@/lib/http';

export type LinkState = 'valid' | 'confirmed' | 'expired' | 'invalid';

export function useConfirmEmail(token: string) {
    return useMutation<{ state: LinkState }, ApiError>({
        mutationFn: () => send<{ state: LinkState }>('/email/verify', { token }),
        // The answer arrives without a visit, so the layout is told what it now shows.
        onSuccess: ({ state }) => setLayoutProps<{ scene: SceneName }>({ scene: linkScene(state) }),
    });
}
