import type { QueryClient } from '@tanstack/react-query';
import type { MaestroValues } from '@/features/onboarding/schemas';

/**
 * The drawing the wizard has just sent. It is stored by a job, so the screen
 * that follows shows the browser's own copy instead of waiting for the server's.
 */
const key = ['onboarding', 'created-drawing'] as const;

export function keepCreatedDrawing(client: QueryClient, { shape, own }: MaestroValues) {
    if (shape === 'own' && own) {
        client.setQueryData(key, own);
    }
}

export const createdDrawing = (client: QueryClient) => client.getQueryData<NonNullable<MaestroValues['own']>>(key);
