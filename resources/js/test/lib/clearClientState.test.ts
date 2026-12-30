import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { clearClientState } from '@/lib/clearClientState';

describe('clearClientState', () => {
    it('leaves nothing of the previous user in the cache', async () => {
        const client = new QueryClient();
        client.setQueryData(['workspaces', '1', 'documents'], ['secret']);

        await clearClientState(client);

        expect(client.getQueryCache().getAll()).toEqual([]);
        expect(client.getMutationCache().getAll()).toEqual([]);
    });
});
