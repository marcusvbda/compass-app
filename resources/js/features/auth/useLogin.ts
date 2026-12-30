import { useMutation } from '@tanstack/react-query';
import type { LoginValues } from '@/features/auth/schemas';
import { type ApiError, send } from '@/lib/http';
import { visit } from '@/lib/visit';

export function useLogin() {
    return useMutation<void, ApiError, LoginValues>({
        mutationFn: (values) => send('/login', values),
        // The server knows which page asked for the sign-in.
        onSuccess: () => visit('/continue'),
    });
}
