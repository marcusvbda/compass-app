import { useMutation } from '@tanstack/react-query';
import type { maestroBody, workspaceBody } from '@/features/onboarding/requests';
import type { Autonomy, TeamValues } from '@/features/onboarding/schemas';
import type { AdministratorDuties } from '@/features/team/DutiesFields';
import { type ApiError, send } from '@/lib/http';

/** Every answer of the wizard, as the server takes it. */
type Answers = ReturnType<typeof workspaceBody> &
    ReturnType<typeof maestroBody> &
    AdministratorDuties &
    TeamValues & { creation_key: string; autonomy: Autonomy };

export function useCreateWorkspace() {
    return useMutation<void, ApiError, Answers>({ mutationFn: (answers) => send('/onboarding', answers) });
}
