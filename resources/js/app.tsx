import '../css/app.css';
import './i18n';
import '@/lib/configureZod';
// Before Inertia, so that a screen can answer "back" first.
import '@/lib/historyInterceptor';
import { createInertiaApp } from '@inertiajs/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { setNonce } from 'get-nonce';
import { Toaster } from '@/components/ui/Toaster';
import { queryClient } from '@/lib/queryClient';
import { configureRealtime } from '@/lib/realtime';

// The progress bar and the dialogs' scroll lock add style elements, which the policy only accepts with
// the response's nonce.
const nonce = document.querySelector<HTMLScriptElement>('script[nonce]')?.nonce;
if (nonce) {
    setNonce(nonce);
}

void createInertiaApp({
    serverHead: true,
    nonce,
    live: configureRealtime(),
    withApp: (app) => (
        <QueryClientProvider client={queryClient}>
            {app}
            <Toaster />
        </QueryClientProvider>
    ),
});
