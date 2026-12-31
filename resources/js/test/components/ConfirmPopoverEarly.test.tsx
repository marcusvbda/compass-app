import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { Button } from '@/components/ui/Button';
import { ConfirmPopover } from '@/components/ui/ConfirmPopover';
import { stubBrowser } from '../support/dom';

// On its own file: the glass is only missing the first time it is asked for.
it('keeps a press that comes before the glass, and asks once it arrives', async () => {
    stubBrowser();
    render(
        <ConfirmPopover
            trigger={<Button>Remove</Button>}
            title="Remove Bia?"
            description="She loses her place."
            confirmLabel="Yes, remove"
            cancelLabel="Keep"
            pending={false}
            error={null}
            onConfirm={() => Promise.resolve()}
        />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));

    expect(await screen.findByRole('dialog', { name: 'Remove Bia?' })).toBeInTheDocument();
});
