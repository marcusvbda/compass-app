import '../css/app.css';
import './i18n';
import '@/lib/configureZod';
import { createInertiaApp } from '@inertiajs/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { AuthLayout } from '@/layouts/auth/AuthLayout';
import { queryClient } from '@/lib/queryClient';

void createInertiaApp({
    serverHead: true,
    // The progress bar adds a style element, which the policy only accepts with the response's nonce.
    nonce: document.querySelector<HTMLScriptElement>('script[nonce]')?.nonce,
    // Kept mounted between the authentication pages, so the scene does not restart.
    layout: (name) => (name.startsWith('Auth/') ? AuthLayout : undefined),
    withApp: (app) => <QueryClientProvider client={queryClient}>{app}</QueryClientProvider>,
});
