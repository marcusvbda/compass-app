import type { QueryClient } from '@tanstack/react-query';
import { notify } from '@/lib/notify';

/** Forgets everything the signed-in user loaded, before another context is shown. */
export async function clearClientState(client: QueryClient) {
    await client.cancelQueries();
    client.clear();
    notify.clear();
}
