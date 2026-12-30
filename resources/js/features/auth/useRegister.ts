import { useMutation } from '@tanstack/react-query';
import type { RegisterValues } from '@/features/auth/schemas';
import { type ApiError, send } from '@/lib/http';
import { visit } from '@/lib/visit';

export function useRegister() {
    return useMutation<void, ApiError, RegisterValues>({
        mutationFn: (values) => send('/register', values),
        onSuccess: () => visit('/email/verify'),
    });
}
