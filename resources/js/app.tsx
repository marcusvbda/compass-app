import '../css/app.css';
import './i18n';
import '@/lib/configureZod';
// Before Inertia, so that a screen can answer "back" first.
import '@/lib/historyInterceptor';
import { createInertiaApp } from '@inertiajs/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { setNonce } from 'get-nonce';
import { AppLayout } from '@/layouts/app/AppLayout';
import { AuthLayout } from '@/layouts/auth/AuthLayout';
import { queryClient } from '@/lib/queryClient';

// The progress bar and the dialogs' scroll lock add style elements, which the policy only accepts with
// the response's nonce.
const nonce = document.querySelector<HTMLScriptElement>('script[nonce]')?.nonce;
if (nonce) {
    setNonce(nonce);
}

void createInertiaApp({
    serverHead: true,
    nonce,
    // Kept mounted between the authentication pages, so the scene does not restart.
    layout: (name) => {
        if (name.startsWith('Auth/')) {
            return AuthLayout;
        }

        // The onboarding frames itself, and themes itself with what is being chosen.
        return name === 'Onboarding' || name === 'Error' ? undefined : AppLayout;
    },
    withApp: (app) => <QueryClientProvider client={queryClient}>{app}</QueryClientProvider>,
});
