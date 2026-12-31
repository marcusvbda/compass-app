import type { ReactElement } from 'react';
import { AppLayout } from '@/layouts/app/AppLayout';
import { SettingsLayout } from '@/layouts/settings/SettingsLayout';
import { renderPage } from './app';

/** A section of the settings inside the frame it is shown in. */
export function renderSettings(page: ReactElement) {
    return renderPage(
        <AppLayout>
            <SettingsLayout>{page}</SettingsLayout>
        </AppLayout>,
    );
}
